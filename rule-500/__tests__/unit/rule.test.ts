// SPDX-License-Identifier: Apache-2.0
import { CreateDatabaseManager, type DatabaseManagerInstance, LoggerService } from '@tazama-lf/frms-coe-lib';
import { type DataCache, type RuleConfig, type RuleResult } from '@tazama-lf/frms-coe-lib/lib/interfaces';
import { handleTransaction } from '../../src';
import { RuleExecutorConfig } from '../../src/rule-002';
import { aql } from '@tazama-lf/frms-coe-lib';

import type { RuleRequest } from '@tazama-lf/frms-coe-lib/lib/interfaces';

jest.mock('@tazama-lf/frms-coe-lib', () => {
  const original = jest.requireActual('@tazama-lf/frms-coe-lib');
  return {
    ...original,
    aql: jest.fn(),
  };
});

const getMockRequest = (): RuleRequest => {
  const transaction = JSON.parse(
    `{"TxTp":"pacs.002.001.12","FIToFIPmtSts":{"GrpHdr":{"MsgId":"6b444365119746c5be7dfb5516ba67c4","CreDtTm":"${new Date(
      'Mon Dec 03 2021 09:24:48 GMT+0000',
    ).toISOString()}"},"TxInfAndSts":{"OrgnlInstrId":"5ab4fc7355de4ef8a75b78b00a681ed2","OrgnlEndToEndId":"2c516801007642dfb892944dde1cf845","TxSts":"ACCC","ChrgsInf":[{"Amt":{"Amt":307.14,"Ccy":"USD"},"Agt":{"FinInstnId":{"ClrSysMmbId":{"MmbId":"dfsp001"}}}},{"Amt":{"Amt":153.57,"Ccy":"USD"},"Agt":{"FinInstnId":{"ClrSysMmbId":{"MmbId":"dfsp001"}}}},{"Amt":{"Amt":30.71,"Ccy":"USD"},"Agt":{"FinInstnId":{"ClrSysMmbId":{"MmbId":"dfsp002"}}}}],"AccptncDtTm":"2021-12-03T15:36:16.000Z","InstgAgt":{"FinInstnId":{"ClrSysMmbId":{"MmbId":"dfsp001"}}},"InstdAgt":{"FinInstnId":{"ClrSysMmbId":{"MmbId":"dfsp002"}}}}}}`,
  );
  transaction.TenantId = 'defaultTenant';
  const quote = {
    transaction,
    networkMap: JSON.parse(
      '{"_key":"26345403","_id":"networkConfiguration/26345403","_rev":"_cxc-1vO---","messages":[{"id":"001@1.0","host":"http://openfaas:8080","cfg":"1.0.0","txTp":"pain.001.001.11","channels":[{"id":"001@1.0","host":"http://openfaas:8080","cfg":"1.0.0","typologies":[{"id":"028@1.0","host":"https://frmfaas.sybrin.com/function/off-typology-processor","cfg":"028@1.0","rules":[{"id":"004@1.0.0","host":"http://openfaas:8080","cfg":"1.0.0"},{"id":"028@1.0","host":"http://openfaas:8080","cfg":"1.0.0"}]},{"id":"029@1.0","host":"https://frmfaas.sybrin.com/function/off-typology-processor","cfg":"029@1.0","rules":[{"id":"003@1.0","host":"http://openfaas:8080","cfg":"1.0"},{"id":"005@1.0","host":"http://openfaas:8080","cfg":"1.0"}]}]},{"id":"002@1.0","host":"http://openfaas:8080","cfg":"1.0","typologies":[{"id":"030@1.0","host":"https://frmfaas.sybrin.com/function/off-typology-processor","cfg":"030@1.0","rules":[{"id":"003@1.0","host":"http://openfaas:8080","cfg":"1.0"},{"id":"006@1.0","host":"http://openfaas:8080","cfg":"1.0"}]},{"id":"031@1.0","host":"https://frmfaas.sybrin.com/function/off-typology-processor","cfg":"031@1.0","rules":[{"id":"003@1.0","host":"http://openfaas:8080","cfg":"1.0"},{"id":"007@1.0","host":"http://openfaas:8080","cfg":"1.0"}]}]}]}]}',
    ),
    DataCache: {
      dbtrId: 'dbtr_516c7065d75b4fcea6fffb52a9539357',
      cdtrId: 'cdtr_b086a1e193794192b32c8af8550d721d',
      dbtrAcctId: 'dbtrAcct_1fd08e408c184dd28cbaeef03bff1af5',
      cdtrAcctId: 'cdtrAcct_d531e1ba4ed84a248fe26617e79fcb64',
    },
  };
  return quote as RuleRequest;
};

const databaseManagerConfig = {
  pseudonyms: {
    certPath: '',
    databaseName: '',
    user: '',
    password: '',
    url: '',
  },
  transactionHistory: {
    certPath: '',
    databaseName: '',
    user: '',
    password: '',
    url: '',
  },
  configuration: {
    certPath: '',
    databaseName: '',
    user: '',
    password: '',
    url: '',
  },
  localCacheConfig: {
    localCacheEnabled: false,
    localCacheTTL: 0,
  },
};
let databaseManager: DatabaseManagerInstance<RuleExecutorConfig>;
let ruleRes: RuleResult;
const loggerService: LoggerService = new LoggerService({ maxCPU: 1, functionName: 'rule-901Test', nodeEnv: 'test' });

const ruleConfig: RuleConfig = {
  id: '002@1.0.0',
  cfg: '1.0.0',
  desc: 'Transaction convergence - debtor',
  config: {
    parameters: {
      maxQueryRange: 86400000,
    },
    exitConditions: [],
    bands: [
      {
        subRuleRef: '.01',
        upperLimit: 5,
        reason: 'No Transaction convergence detected on debtor account',
      },
      {
        subRuleRef: '.02',
        lowerLimit: 5,
        reason: 'Transaction convergence detected on debtor account',
      },
    ],
  },
};

beforeAll(async () => {
  databaseManager = await CreateDatabaseManager(databaseManagerConfig);
  ruleRes = {
    id: '002@1.0.0',
    cfg: '1.0.0',
    tenantId: 'DEFAULT',
    subRuleRef: '.00',
    reason: '',
  };
});

afterAll(() => {
  databaseManager.quit();
});

const determineOutcome = (value: number, ruleConfig: RuleConfig, ruleResult: RuleResult): RuleResult => {
  if (value != null) {
    if (ruleConfig.config.bands)
      for (const band of ruleConfig.config.bands) {
        if ((!band.lowerLimit || value >= band.lowerLimit) && (!band.upperLimit || value < band.upperLimit)) {
          ruleResult.subRuleRef = band.subRuleRef;
          ruleResult.reason = band.reason;
          break;
        }
      }
  } else throw new Error('Value provided undefined, so cannot determine rule outcome');
  return ruleResult;
};
let dataCache: DataCache = {};
let req: RuleRequest;
let lastAqlCall: any = null;
beforeEach(() => {
  req = getMockRequest();
  lastAqlCall = null;
  (aql as unknown as jest.Mock).mockImplementation((strings: any, ...values: any[]) => {
    lastAqlCall = { strings, values };
    return { strings, values };
  });
  (aql as unknown as jest.Mock).mockClear();
});

describe('Happy path', () => {
  const amounts = 2;

  it('Should respond with .01: No Transaction convergence detected on debtor account', async () => {
    // Mocking the request of getting oldes transation timestamp
    const mockQueryFn = jest.fn();
    const mockBatchesAllFn = jest.fn().mockResolvedValue([[amounts]]);
    databaseManager._pseudonymsDb.query = mockQueryFn.mockResolvedValue({
      batches: {
        all: mockBatchesAllFn,
      },
    });
    jest.spyOn(databaseManager._pseudonymsDb, 'query');

    const res = await handleTransaction(req, determineOutcome, ruleRes, loggerService, ruleConfig, databaseManager);

    expect(res).toEqual(
      JSON.parse(
        '{"id":"002@1.0.0", "cfg":"1.0.0","subRuleRef":".01","reason":"No Transaction convergence detected on debtor account","tenantId":"DEFAULT"}',
      ),
    );
  });

  it('Should respond with .02: Transaction convergence detected on debtor account', async () => {
    const mockQueryFn = jest.fn();

    const mockBatchesAllFn = jest.fn().mockResolvedValue([[10]]);
    databaseManager._pseudonymsDb.query = mockQueryFn.mockResolvedValue({
      batches: {
        all: mockBatchesAllFn,
      },
    });
    jest.spyOn(databaseManager._pseudonymsDb, 'query');

    const res = await handleTransaction(req, determineOutcome, ruleRes, loggerService, ruleConfig, databaseManager);

    expect(res).toEqual(
      JSON.parse(
        '{"id":"002@1.0.0", "cfg":"1.0.0","subRuleRef":".02","reason":"Transaction convergence detected on debtor account","tenantId":"DEFAULT"}',
      ),
    );
  });
});

describe('Multitenancy', () => {
  it('Should use correct tenantId in query and respond for tenantA', async () => {
    const tenantA = 'tenantA';
    const amounts = 3;
    const ruleConfigA = { ...ruleConfig, tenantId: tenantA };
    req.transaction.TenantId = tenantA;
    const mockQueryFn = jest.fn();
    const mockBatchesAllFn = jest.fn().mockResolvedValue([[amounts]]);
    databaseManager._pseudonymsDb.query = mockQueryFn.mockResolvedValue({
      batches: {
        all: mockBatchesAllFn,
      },
    });
    jest.spyOn(databaseManager._pseudonymsDb, 'query');

    const res = await handleTransaction(req, determineOutcome, ruleRes, loggerService, ruleConfigA, databaseManager);

    expect(res).toEqual(
      expect.objectContaining({
        subRuleRef: '.01',
        reason: 'No Transaction convergence detected on debtor account',
      }),
    );
    // Check that tenantId is used in aql call
    expect(lastAqlCall).not.toBeNull();
    const foundTenantA = lastAqlCall.values.some(
      (v: any) =>
        (typeof v === 'string' && v === tenantA) ||
        (typeof v === 'object' && v !== null && Array.isArray(v.values) && v.values.includes(tenantA)),
    );
    expect(foundTenantA).toBe(true);
  });

  it('Should use correct tenantId in query and respond for tenantB', async () => {
    const tenantB = 'tenantB';
    const amounts = 10;
    const ruleConfigB = { ...ruleConfig, tenantId: tenantB };
    req.transaction.TenantId = tenantB;
    const mockQueryFn = jest.fn();
    const mockBatchesAllFn = jest.fn().mockResolvedValue([[amounts]]);
    databaseManager._pseudonymsDb.query = mockQueryFn.mockResolvedValue({
      batches: {
        all: mockBatchesAllFn,
      },
    });
    jest.spyOn(databaseManager._pseudonymsDb, 'query');

    const res = await handleTransaction(req, determineOutcome, ruleRes, loggerService, ruleConfigB, databaseManager);

    expect(res).toEqual(
      expect.objectContaining({
        subRuleRef: '.02',
        reason: 'Transaction convergence detected on debtor account',
      }),
    );
    // Check that tenantId is used in aql call
    expect(lastAqlCall).not.toBeNull();
    const foundTenantB = lastAqlCall.values.some(
      (v: any) =>
        (typeof v === 'string' && v === tenantB) ||
        (typeof v === 'object' && v !== null && Array.isArray(v.values) && v.values.includes(tenantB)),
    );
    expect(foundTenantB).toBe(true);
  });
});

describe('Exit conditions', () => {
  test('No transactions', async () => {
    const mockQueryFn = jest.fn();

    const mockBatchesAllFn = jest.fn().mockResolvedValue([[0]]);
    databaseManager._pseudonymsDb.query = mockQueryFn.mockResolvedValue({
      batches: {
        all: mockBatchesAllFn,
      },
    });
    jest.spyOn(databaseManager._pseudonymsDb, 'query');

    try {
      await handleTransaction(req, determineOutcome, ruleRes, loggerService, ruleConfig, databaseManager);
    } catch (error) {
      expect((error as Error).message).toBe('Data error: irretrievable transaction history');
    }
  });

  test('Not a number', async () => {
    const mockQueryFn = jest.fn();

    const mockBatchesAllFn = jest.fn().mockResolvedValue([['abc']]);
    databaseManager._pseudonymsDb.query = mockQueryFn.mockResolvedValue({
      batches: {
        all: mockBatchesAllFn,
      },
    });
    jest.spyOn(databaseManager._pseudonymsDb, 'query');

    try {
      await handleTransaction(req, determineOutcome, ruleRes, loggerService, ruleConfig, databaseManager);
    } catch (error) {
      expect((error as Error).message).toBe('Data error: query result type mismatch - expected a number');
    }
  });

  test('Invalid query result', async () => {
    // Mocking the request of getting oldes transation timestamp
    const mockQueryFn = jest.fn();
    const mockBatchesAllFn = jest.fn().mockResolvedValue([[undefined]]);
    databaseManager._pseudonymsDb.query = mockQueryFn.mockResolvedValue({
      batches: {
        all: mockBatchesAllFn,
      },
    });
    jest.spyOn(databaseManager._pseudonymsDb, 'query');

    try {
      await handleTransaction(req, determineOutcome, ruleRes, loggerService, ruleConfig, databaseManager);
    } catch (error) {
      expect((error as Error).message).toBe('Data error: irretrievable transaction history');
    }
  });

  test('no data cache', async () => {
    // Mocking the request of getting oldes transation timestamp
    const mockQueryFn = jest.fn();
    const mockBatchesAllFn = jest.fn().mockResolvedValue([[undefined]]);
    databaseManager._pseudonymsDb.query = mockQueryFn.mockResolvedValue({
      batches: {
        all: mockBatchesAllFn,
      },
    });
    jest.spyOn(databaseManager._pseudonymsDb, 'query');

    try {
      await handleTransaction(
        { ...req, DataCache: { ...dataCache, cdtrAcctId: undefined } },
        determineOutcome,
        ruleRes,
        loggerService,
        ruleConfig,
        databaseManager,
      );
    } catch (error) {
      expect((error as Error).message).toBe('Data Cache does not have required dbtrAcctId');
    }

    try {
      await handleTransaction(
        { ...req, DataCache: {} as DataCache },
        determineOutcome,
        ruleRes,
        loggerService,
        ruleConfig,
        databaseManager,
      );
    } catch (error) {
      expect((error as Error).message).toBe('Data Cache does not have required dbtrAcctId');
    }
  });

  it('Invalid config', async () => {
    const mockQueryFn = jest.fn();

    const mockBatchesAllFn = jest.fn().mockResolvedValue([['abc']]);
    databaseManager._pseudonymsDb.query = mockQueryFn.mockResolvedValue({
      batches: {
        all: mockBatchesAllFn,
      },
    });
    jest.spyOn(databaseManager._pseudonymsDb, 'query');
    try {
      await handleTransaction(
        req,
        determineOutcome,
        ruleRes,
        loggerService,
        {
          ...ruleConfig,
          config: { ...ruleConfig.config, parameters: { '1': 2 } },
        },
        databaseManager,
      );
    } catch (error) {
      expect((error as Error).message).toBe('Invalid config provided - maxQueryRange parameter not provided');
    }
    try {
      await handleTransaction(
        req,
        determineOutcome,
        ruleRes,
        loggerService,
        {
          ...ruleConfig,
          config: { ...ruleConfig.config, parameters: undefined },
        },
        databaseManager,
      );
    } catch (error) {
      expect((error as Error).message).toBe('Invalid config provided - parameters not provided');
    }
    try {
      await handleTransaction(
        req,
        determineOutcome,
        ruleRes,
        loggerService,
        {
          ...ruleConfig,
          config: { ...ruleConfig.config, bands: undefined },
        },
        databaseManager,
      );
    } catch (error) {
      expect((error as Error).message).toBe('Invalid config provided - bands not provided');
    }
    try {
      await handleTransaction(
        req,
        determineOutcome,
        ruleRes,
        loggerService,
        {
          ...ruleConfig,
          config: { ...ruleConfig.config, parameters: undefined },
        },
        databaseManager,
      );
    } catch (error) {
      expect((error as Error).message).toBe('Invalid config provided - parameters not provided');
    }
  });
});
