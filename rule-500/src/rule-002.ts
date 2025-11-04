// SPDX-License-Identifier: Apache-2.0
import type { DatabaseManagerInstance, LoggerService, ManagerConfig } from '@tazama-lf/frms-coe-lib';
import type { RuleConfig, RuleResult, RuleRequest } from '@tazama-lf/frms-coe-lib/lib/interfaces';

export type RuleExecutorConfig = Required<Pick<ManagerConfig, 'transactionHistory' | 'pseudonyms' | 'configuration' | 'localCacheConfig'>>;

export const handleTransaction = async (
  req: RuleRequest,
  determineOutcome: (value: number, ruleConfig: RuleConfig, ruleResult: RuleResult) => RuleResult,
  ruleRes: RuleResult,
  _loggerService: LoggerService,
  ruleConfig: RuleConfig,
  databaseManager: DatabaseManagerInstance<RuleExecutorConfig>,
): Promise<RuleResult> => {
  // Rule 500: Amount-based risk analysis

  if (!ruleConfig.config.parameters) {
    throw new Error('Invalid config provided - parameters not provided');
  }
  if (!ruleConfig.config.bands) {
    throw new Error('Invalid config provided - bands not provided');
  }

  // Extract transaction amount from the request
  let transactionAmount: number;
  
  // Try to get amount from transaction object (using any to bypass type checking)
  const txn = req.transaction as any;
  
  if (txn.amount && typeof txn.amount === 'number') {
    transactionAmount = txn.amount;
  }
  else {
    throw new Error('Data error: transaction amount missing or invalid');
  }
  

  if (typeof transactionAmount !== 'number' || isNaN(transactionAmount)) {
    throw new Error('Data error: transaction amount not found or invalid');
  }

  // Rule 500 logic: Simple amount-based classification
  // No database query needed - just analyze the transaction amount directly
  return determineOutcome(transactionAmount, ruleConfig, ruleRes);
};
