import React, { useMemo, useState } from 'react';
import {
  Landmark,
  Coins,
  CreditCard,
  ShieldCheck,
  ArrowUpRight,
  ArrowDownRight,
  Vault,
  TrendingUp,
} from 'lucide-react';
import { getFactionPerks } from '../engine/factionEngine';
import { PlayerState, StarSystem } from '../types/game';
import { soundFX } from '../utils/sound';

interface BankPanelProps {
  system: StarSystem;
  player: PlayerState;
  onTakeLoan: (amount: number, repayment: number) => void;
  onRepayDebt: (amount: number) => void;
  onBankDeposit: (amount: number) => void;
  onBankWithdraw: (amount: number) => void;
}

function projectCompound(principal: number, dailyRate: number, days: number): number {
  if (principal <= 0) return 0;
  let bal = principal;
  for (let i = 0; i < days; i++) {
    bal += Math.max(1, Math.round(bal * dailyRate));
  }
  return bal - principal;
}

export const BankPanel: React.FC<BankPanelProps> = ({
  system,
  player,
  onTakeLoan,
  onRepayDebt,
  onBankDeposit,
  onBankWithdraw,
}) => {
  const debt = player.debt ?? 0;
  const bankBalance = player.bankBalance ?? 0;
  const interestEarned = player.bankInterestEarned ?? 0;
  const creditLimit = 500000;
  const availableCredit = Math.max(0, creditLimit - debt);

  const isPrime = debt === 0;
  const guildPerks = getFactionPerks('guilds', player.reputation.guilds ?? 0);
  const baseRate = isPrime ? 0.015 : 0.008;
  const dailyRate = baseRate + guildPerks.vaultBonusDailyRate;
  const guildPct = (guildPerks.vaultBonusDailyRate * 100).toFixed(2);
  const dailyRateLabel =
    guildPerks.vaultBonusDailyRate > 0
      ? `${(dailyRate * 100).toFixed(2)}% / day (+${guildPct}% Guild)`
      : isPrime
      ? '1.5% / day (Prime)'
      : '0.8% / day (Standard)';

  const [vaultMode, setVaultMode] = useState<'deposit' | 'withdraw'>('deposit');
  const [amountInput, setAmountInput] = useState<string>('1000');

  const maxVaultAmount = vaultMode === 'deposit' ? player.credits : bankBalance;
  const parsedAmount = Math.max(0, Math.floor(Number(amountInput) || 0));
  const clampedAmount = Math.min(parsedAmount, maxVaultAmount);

  const projectedBalance = useMemo(() => {
    if (vaultMode === 'deposit') return bankBalance + clampedAmount;
    return Math.max(0, bankBalance - clampedAmount);
  }, [vaultMode, bankBalance, clampedAmount]);

  const yield1d = projectCompound(projectedBalance, dailyRate, 1);
  const yield7d = projectCompound(projectedBalance, dailyRate, 7);
  const yield30d = projectCompound(projectedBalance, dailyRate, 30);

  const loanOffers = [
    {
      id: 'small',
      title: 'Emergency Bridge Loan',
      amount: 10000,
      repay: 12000,
      desc: 'Quick liquidity injection for fuel and basic supplies.',
    },
    {
      id: 'medium',
      title: 'Cargo Expansion Line',
      amount: 50000,
      repay: 60000,
      desc: 'Moderate funding for bulk trade and ship upgrades.',
    },
    {
      id: 'large',
      title: 'Syndicate Venture Capital',
      amount: 200000,
      repay: 240000,
      desc: 'Heavy capital backing for capital freighters and elite licenses.',
    },
  ];

  const handleVaultSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (clampedAmount <= 0) return;
    soundFX.playTrade();
    if (vaultMode === 'deposit') {
      onBankDeposit(clampedAmount);
    } else {
      onBankWithdraw(clampedAmount);
    }
  };

  const applyPreset = (amt: number) => {
    soundFX.playClick();
    setAmountInput(String(Math.max(0, Math.min(maxVaultAmount, Math.floor(amt)))));
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-transparent p-4 lg:p-6">
      <div className="max-w-[1280px] w-full mx-auto flex-1 min-h-0 flex flex-col gap-4">
        {/* Header */}
        <div className="shrink-0 flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#26262A] pb-3.5">
          <div>
            <div className="text-xs text-zinc-400 flex items-center gap-2">
              <span>{system.name} Financial District</span>
              <span aria-hidden="true">·</span>
              <span>{system.security}</span>
              <span aria-hidden="true">·</span>
              <span>Central Bank Branch</span>
            </div>
            <h1
              className="text-2xl font-bold text-zinc-50 mt-1"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Savings Vault &amp; Credit Office
            </h1>
          </div>

          <div className="text-xs font-mono tabular-nums text-zinc-400">
            Standing:{' '}
            <span className={isPrime ? 'text-emerald-400 font-semibold' : 'text-amber-400 font-semibold'}>
              {isPrime ? 'Prime Account' : 'Leveraged Account'}
            </span>
          </div>
        </div>

        {/* 4-Column Account KPI Strip */}
        <div className="shrink-0 grid grid-cols-2 lg:grid-cols-4 bg-[#171719]/76 backdrop-blur-sm border border-[#26262A] rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-[#26262A]">
          <div className="p-4">
            <div className="text-xs text-zinc-400 flex items-center gap-1.5">
              <Coins className="w-3.5 h-3.5 text-amber-400" />
              <span>Wallet Credits</span>
            </div>
            <div className="text-lg font-bold font-mono tabular-nums text-amber-400 mt-1">
              {player.credits.toLocaleString()} cr
            </div>
            <div className="text-[11px] text-zinc-500 mt-0.5">Liquid trading capital</div>
          </div>

          <div className="p-4">
            <div className="text-xs text-zinc-400 flex items-center gap-1.5">
              <Vault className="w-3.5 h-3.5 text-emerald-400" />
              <span>Vault Deposits</span>
            </div>
            <div className="text-lg font-bold font-mono tabular-nums text-emerald-400 mt-1">
              {bankBalance.toLocaleString()} cr
            </div>
            <div className="text-[11px] text-zinc-500 mt-0.5 font-mono tabular-nums">
              Earned: +{interestEarned.toLocaleString()} cr total
            </div>
          </div>

          <div className="p-4">
            <div className="text-xs text-zinc-400 flex items-center gap-1.5">
              <TrendingUp className="w-3.5 h-3.5 text-sky-400" />
              <span>Daily Interest Rate</span>
            </div>
            <div className="text-lg font-bold font-mono tabular-nums text-zinc-100 mt-1">
              {dailyRateLabel}
            </div>
            <div className="text-[11px] text-zinc-500 mt-0.5">
              Compounds each travel day
            </div>
          </div>

          <div className="p-4">
            <div className="text-xs text-zinc-400 flex items-center gap-1.5">
              <CreditCard className="w-3.5 h-3.5 text-rose-400" />
              <span>Active Debt</span>
            </div>
            <div
              className={`text-lg font-bold font-mono tabular-nums mt-1 ${
                debt > 0 ? 'text-rose-400' : 'text-zinc-200'
              }`}
            >
              {debt.toLocaleString()} cr
            </div>
            <div className="text-[11px] text-zinc-500 mt-0.5 font-mono tabular-nums">
              Credit left: {availableCredit.toLocaleString()} cr
            </div>
          </div>
        </div>

        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 lg:grid-rows-[minmax(0,1fr)] gap-5">
          {/* Left: Savings Vault (Deposits, Interest, Withdrawals) */}
          <div className="lg:col-span-6 bg-[#171719]/76 backdrop-blur-sm border border-[#26262A] rounded-xl p-5 space-y-4 overflow-y-auto">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-zinc-100 flex items-center gap-2">
                  <Vault className="w-4 h-4 text-emerald-400" />
                  <span>Galactic Savings Vault</span>
                </h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Deposit credits to earn daily compounding interest, or withdraw anytime.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-1 p-1 bg-[#0B0B0C] border border-[#26262A] rounded-lg shrink-0 self-start">
                <button
                  type="button"
                  onClick={() => {
                    soundFX.playClick();
                    setVaultMode('deposit');
                    setAmountInput(
                      String(Math.min(player.credits, Math.max(1000, Math.floor(player.credits * 0.25))))
                    );
                  }}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    vaultMode === 'deposit'
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  Deposit
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundFX.playClick();
                    setVaultMode('withdraw');
                    setAmountInput(String(bankBalance));
                  }}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    vaultMode === 'withdraw'
                      ? 'bg-amber-400/20 text-amber-300'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  Withdraw
                </button>
              </div>
            </div>

            <form onSubmit={handleVaultSubmit} className="space-y-3 pt-2 border-t border-[#26262A]">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="vault-amount" className="text-zinc-300 font-medium">
                  {vaultMode === 'deposit' ? 'Deposit Amount' : 'Withdrawal Amount'}
                </label>
                <span className="font-mono tabular-nums text-zinc-400">
                  Max: {maxVaultAmount.toLocaleString()} cr
                </span>
              </div>

              <div className="flex items-center gap-2">
                <input
                  id="vault-amount"
                  type="number"
                  min={0}
                  max={maxVaultAmount}
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  className="flex-1 px-3 py-2 text-sm font-mono tabular-nums bg-[#111113] border border-[#26262A] rounded-lg text-zinc-100 focus:outline-none focus:border-amber-400"
                  placeholder="0"
                />
                <button
                  type="submit"
                  disabled={clampedAmount <= 0}
                  className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:bg-[#111113] disabled:text-zinc-500 disabled:cursor-not-allowed ${
                    vaultMode === 'deposit'
                      ? 'bg-emerald-400 text-zinc-950 hover:bg-emerald-300'
                      : 'bg-amber-400 text-zinc-950 hover:bg-amber-300'
                  }`}
                >
                  {vaultMode === 'deposit' ? (
                    <ArrowDownRight className="w-3.5 h-3.5" />
                  ) : (
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {vaultMode === 'deposit' ? 'Deposit' : 'Withdraw'}{' '}
                    {clampedAmount > 0 ? `${clampedAmount.toLocaleString()} cr` : ''}
                  </span>
                </button>
              </div>

              <div className="grid grid-cols-5 gap-1.5">
                {[
                  { label: '1,000', val: 1000 },
                  { label: '5,000', val: 5000 },
                  { label: '25,000', val: 25000 },
                  { label: '50%', val: Math.floor(maxVaultAmount * 0.5) },
                  { label: vaultMode === 'deposit' ? 'Max' : 'All', val: maxVaultAmount },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    disabled={maxVaultAmount <= 0}
                    onClick={() => applyPreset(preset.val)}
                    className="py-1.5 text-[11px] font-mono tabular-nums rounded-md bg-[#111113] border border-[#26262A] text-zinc-300 hover:border-[#34343A] hover:bg-[#171719] hover:text-zinc-100 disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </form>

            {/* Interest Forecast */}
            <div className="pt-3 border-t border-[#26262A] space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-zinc-300 font-medium">
                  Compound Interest Forecast
                </span>
                <span className="font-mono tabular-nums text-zinc-400">
                  On {projectedBalance.toLocaleString()} cr
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2.5 text-xs font-mono tabular-nums">
                <div className="p-3 rounded-lg bg-[#111113] border border-[#26262A]">
                  <div className="text-[11px] text-zinc-500 font-sans">1 Day Jump</div>
                  <div className="text-emerald-400 font-semibold mt-0.5">
                    +{yield1d.toLocaleString()} cr
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-[#111113] border border-[#26262A]">
                  <div className="text-[11px] text-zinc-500 font-sans">7 Days</div>
                  <div className="text-emerald-400 font-semibold mt-0.5">
                    +{yield7d.toLocaleString()} cr
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-[#111113] border border-[#26262A]">
                  <div className="text-[11px] text-zinc-500 font-sans">30 Days</div>
                  <div className="text-emerald-400 font-semibold mt-0.5">
                    +{yield30d.toLocaleString()} cr
                  </div>
                </div>
              </div>

              <p className="text-[11px] text-zinc-500 leading-relaxed">
                {isPrime
                  ? 'Prime debt-free rate active (1.5% base daily).'
                  : 'Standard rate active (0.8% base daily) while debt is outstanding.'}{' '}
                {guildPerks.vaultBonusDailyRate > 0
                  ? `Free Merchant Guilds (${guildPerks.tier}) adds +${guildPct}%/day Vault Dividend.`
                  : 'Reach Favorable (+10) with Free Merchant Guilds for +0.15% to +0.30%/day Vault Dividends.'}
              </p>
            </div>
          </div>

          {/* Right: Credit Lines & Debt Repayment */}
          <div className="lg:col-span-6 flex flex-col min-h-0 gap-4">
            <div className="flex-1 min-h-0 bg-[#171719]/76 backdrop-blur-sm border border-[#26262A] rounded-xl p-5 flex flex-col gap-3">
              <div className="shrink-0">
                <h2 className="text-sm font-semibold text-zinc-100 flex items-center gap-2">
                  <Landmark className="w-4 h-4 text-amber-400" />
                  <span>Credit Lines &amp; Loans</span>
                </h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Borrow working capital against your captain credentials. Max limit:{' '}
                  {creditLimit.toLocaleString()} cr.
                </p>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-2.5">
                {loanOffers.map((offer) => {
                  const canBorrow = debt + offer.repay <= creditLimit;
                  return (
                    <div
                      key={offer.id}
                      className="p-3.5 rounded-xl bg-[#111113] border border-[#26262A] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-0.5">
                        <div className="text-xs font-semibold text-zinc-100">
                          {offer.title}
                        </div>
                        <div className="text-[11px] text-zinc-400">{offer.desc}</div>
                        <div className="text-[11px] font-mono text-zinc-500 tabular-nums pt-0.5">
                          Principal:{' '}
                          <span className="text-amber-400">
                            +{offer.amount.toLocaleString()} cr
                          </span>{' '}
                          · Repayment:{' '}
                          <span className="text-rose-400">
                            {offer.repay.toLocaleString()} cr
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={!canBorrow}
                        onClick={() => {
                          soundFX.playTrade();
                          onTakeLoan(offer.amount, offer.repay);
                        }}
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#171719] border border-[#26262A] text-zinc-100 hover:bg-[#111113] hover:border-[#34343A] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
                      >
                        <ArrowUpRight className="w-3.5 h-3.5 text-amber-400" />
                        <span>Borrow {offer.amount.toLocaleString()}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Debt Repayment Card */}
            <div className="shrink-0 bg-[#171719]/76 backdrop-blur-sm border border-[#26262A] rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-zinc-100 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  <span>Debt Repayment</span>
                </h3>
                <span className="text-xs font-mono tabular-nums text-zinc-400">
                  Capacity: {availableCredit.toLocaleString()} cr
                </span>
              </div>

              {debt > 0 ? (
                <div className="space-y-2.5 pt-1">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={player.credits < 5000 || debt < 5000}
                      onClick={() => {
                        soundFX.playTrade();
                        onRepayDebt(5000);
                      }}
                      className="px-3 py-2 text-xs font-semibold rounded-lg bg-[#111113] border border-[#26262A] text-zinc-100 hover:bg-[#171719] hover:border-[#34343A] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                    >
                      Repay 5,000 cr
                    </button>
                    <button
                      type="button"
                      disabled={player.credits < 25000 || debt < 25000}
                      onClick={() => {
                        soundFX.playTrade();
                        onRepayDebt(25000);
                      }}
                      className="px-3 py-2 text-xs font-semibold rounded-lg bg-[#111113] border border-[#26262A] text-zinc-100 hover:bg-[#171719] hover:border-[#34343A] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                    >
                      Repay 25,000 cr
                    </button>
                  </div>
                  <button
                    type="button"
                    disabled={player.credits <= 0 || debt <= 0}
                    onClick={() => {
                      soundFX.playTrade();
                      onRepayDebt(debt);
                    }}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold rounded-lg bg-amber-400 text-zinc-950 hover:bg-amber-300 disabled:bg-[#111113] disabled:text-zinc-600 disabled:cursor-not-allowed transition-colors"
                  >
                    <ArrowDownRight className="w-3.5 h-3.5" />
                    <span>
                      Repay All Debt ({Math.min(debt, player.credits).toLocaleString()} cr)
                    </span>
                  </button>
                </div>
              ) : (
                <div className="p-3.5 rounded-lg bg-[#111113] border border-[#26262A] text-xs text-zinc-400">
                  Zero outstanding debt. Your Savings Vault earns the full 1.5% daily Prime rate.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
