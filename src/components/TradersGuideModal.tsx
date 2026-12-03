import React, { useState } from 'react';
import {
  X,
  BookOpen,
  Store,
  Briefcase,
  Compass,
  Trophy,
} from 'lucide-react';
import { soundFX } from '../utils/sound';

type GuideTab = 'MARKETS' | 'JOBS_SHIPS' | 'NAVIGATION' | 'SAVES_MILESTONES';

interface TradersGuideModalProps {
  onClose: () => void;
}

const GUIDE_TABS: { id: GuideTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'MARKETS', label: 'Markets & Fabrication', icon: Store },
  { id: 'JOBS_SHIPS', label: 'Jobs, Ships & Upgrades', icon: Briefcase },
  { id: 'NAVIGATION', label: 'Navigation & Blockades', icon: Compass },
  { id: 'SAVES_MILESTONES', label: 'Saves & Milestones', icon: Trophy },
];

export const TradersGuideModal: React.FC<TradersGuideModalProps> = ({ onClose }) => {
  const [activeTab, setActiveTab] = useState<GuideTab>('MARKETS');

  return (
    <div className="fixed inset-0 z-[70] bg-[#0B0B0C]/55 backdrop-blur-md flex items-center justify-center p-4">
      <div className="w-full max-w-3xl bg-[#171719] border border-[#26262A] rounded-xl overflow-hidden flex flex-col max-h-[88vh]">
        {/* Header */}
        <div className="px-6 py-4 bg-[#171719] border-b border-[#26262A] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-5 h-5 text-amber-400 shrink-0" />
            <div>
              <h3
                className="text-lg font-bold text-zinc-100"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Starbound Frontier — Trader&apos;s Guide
              </h3>
              <p className="text-xs text-zinc-400">
                Commercial operations manual · Available anytime from Start Menu or Top Bar
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              soundFX.playClick();
              onClose();
            }}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-[#111113] transition-colors"
            aria-label="Close Trader's Guide"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Section Tabs */}
        <div className="px-6 py-3 bg-[#0B0B0C] border-b border-[#26262A] flex items-center gap-1.5 overflow-x-auto shrink-0">
          {GUIDE_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  soundFX.playClick();
                  setActiveTab(tab.id);
                }}
                className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#171719] text-amber-400'
                    : 'text-zinc-400 hover:text-zinc-200 hover:bg-[#171719]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 p-6 overflow-y-auto space-y-4 text-sm text-zinc-300 leading-relaxed">
          {activeTab === 'MARKETS' && (
            <>
              <div className="p-4 rounded-xl bg-[#111113] border border-[#26262A] space-y-1.5">
                <h4 className="font-semibold text-zinc-100">
                  1. Live Supply, Demand &amp; Price Impact
                </h4>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Each star system produces and consumes goods daily based on its Economy Type
                  (Mining, Agricultural, Refinery, Industrial, High-Tech, Trade Hub, or Frontier).
                  Buying large lots drains local stock and pushes prices upward; dumping surplus
                  goods lowers local prices until production cycles rebalance the exchange.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-[#111113] border border-[#26262A] space-y-1.5">
                <h4 className="font-semibold text-zinc-100">
                  2. Station Manufacturing Chains
                </h4>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Refinery, Industrial, Agricultural, Trade Hub, and High-Tech stations run
                  specialized fabrication bays converting raw feedstocks into high-margin finished
                  goods—including Alloy Plates, Synthetic Polymers, Fuel Cells, Cryo-Coolant,
                  Microprocessors, Medical Kits, and Quantum Cores. Bring the required inputs in
                  your cargo hold and pay the processing fee to fabricate batches directly.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-[#111113] border border-[#26262A] space-y-1.5">
                <h4 className="font-semibold text-zinc-100">
                  3. Trade Relays &amp; Galactic Trade Ledger
                </h4>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Market prices are recorded only for systems you have personally docked at or
                  scanned. Install a <span className="text-zinc-200 font-medium">Trade Relay</span>{' '}
                  (1-hop scanner) or <span className="text-zinc-200 font-medium">Subspace Trade Relay</span>{' '}
                  (3-hop scanner) at any Shipyard to unlock the <span className="text-zinc-200 font-medium">Trade Ledger</span>{' '}
                  and compare live arbitrage spreads across scanned systems.
                </p>
              </div>
            </>
          )}

          {activeTab === 'JOBS_SHIPS' && (
            <>
              <div className="p-4 rounded-xl bg-[#111113] border border-[#26262A] space-y-1.5">
                <h4 className="font-semibold text-zinc-100">
                  1. Starting Jobs &amp; Commercial Licenses
                </h4>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Your starting career assigns both your opening license and matching vessel:
                  <span className="text-zinc-200 font-medium"> Merchant</span> begins with the
                  Freight / Cargo License and Mule Cargo Ship (60t hold);{' '}
                  <span className="text-zinc-200 font-medium">Taxi</span> begins with the
                  Passenger Taxi License and Heron Shuttle (8 berths);{' '}
                  <span className="text-zinc-200 font-medium">Courier</span> begins with the
                  Courier Dispatch License and fast Sparrow Courier. Visit Spaceport Contract
                  boards to purchase the remaining licenses and unlock all charter types.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-[#111113] border border-[#26262A] space-y-1.5">
                <h4 className="font-semibold text-zinc-100">
                  2. Fleet Upgrades &amp; Custom Ship Naming
                </h4>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Major starports feature drydock Shipyards selling 6 ship classes—up to the
                  balanced Pathfinder Brig, armed Valkyrie Clipper, and 240t Goliath Hauler. Name
                  your vessel at charter launch or whenever purchasing a new hull at a Shipyard.
                  Trade-in covers 65% of your old hull&apos;s base value.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-[#111113] border border-[#26262A] space-y-1.5">
                <h4 className="font-semibold text-zinc-100">
                  3. Modular Equipment &amp; Module Transfers
                </h4>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Equip cargo racks, passenger cabin expansions, auxiliary fuel cells, calibrated
                  jump coils, titanium armor, point-defense turrets, or trade relays into open
                  ship slots. When buying a bigger vessel, you can transfer existing installed
                  modules over for a flat{' '}
                  <span className="font-mono text-amber-400 tabular-nums">250 cr</span> per module.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-[#111113] border border-[#26262A] space-y-1.5">
                <h4 className="font-semibold text-zinc-100">
                  4. Credit Offices &amp; Banking
                </h4>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Visit the station Credit Office to borrow business capital against your captain credentials
                  or make partial and full debt repayments to maintain a pristine credit rating.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-[#111113] border border-[#26262A] space-y-1.5">
                <h4 className="font-semibold text-amber-400">
                  5. Diplomatic Courier Missions
                </h4>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Courier contracts feature high-stakes political dispatches, treaty ratifications, and
                  classified envoy packets offering exceptionally high payouts and large faction
                  reputation rewards.
                </p>
              </div>
            </>
          )}

          {activeTab === 'NAVIGATION' && (
            <>
              <div className="p-4 rounded-xl bg-[#111113] border border-[#26262A] space-y-1.5">
                <h4 className="font-semibold text-zinc-100">
                  1. Hyperlane Routing &amp; Fuel Planning
                </h4>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Click any star system on the Galaxy Map to plot the lowest-fuel multi-hop route
                  from your current berth. Always confirm fuel consumption before jumping into
                  frontier loops, and top off Deuterium reactor fuel at Spaceports when margins
                  are thin.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-[#111113] border border-[#26262A] space-y-1.5">
                <h4 className="font-semibold text-zinc-100">
                  2. Security Tiers, Customs &amp; Black Market Smuggling
                </h4>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  High Security lanes run Directorate customs sweeps—carrying Restricted Stims risks
                  fines and seizures. During customs encounters, you can submit to scans, offer
                  bribes, burn thrusters to flee, or <span className="text-rose-400 font-medium">Jettison Contraband</span>{' '}
                  into deep space to evade confiscation. Visit underworld Black Market dens to trade
                  illicit goods away from Directorate sensor nets.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-[#111113] border border-[#26262A] space-y-1.5">
                <h4 className="font-semibold text-rose-300">
                  3. Breaking Pirate Blockades
                </h4>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Systems marked with a crimson ring on the Galaxy Map are under an active{' '}
                  <span className="text-rose-300 font-medium">Pirate Blockade</span>. While
                  blockaded, local Markets and Fabrication bays lock down. Dock at the system and
                  click <span className="text-zinc-100 font-medium">Engage Blockade Raiders</span>{' '}
                  inside the Spaceport warning banner to fight the corsair fleet—winning clears
                  the blockade immediately, reopens orbital trade, pays a combat bounty, and earns
                  faction reputation.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-[#111113] border border-[#26262A] space-y-1.5">
                <h4 className="font-semibold text-amber-300">
                  4. Faction Territories, Standing Perks &amp; Border Skirmishes
                </h4>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Every sector belongs to one of five powers—visible via the Galaxy Map{' '}
                  <span className="text-zinc-100 font-medium">Territories</span> overlay and
                  dashed cross-border lanes. Building <span className="text-emerald-400 font-medium">Favorable (+10)</span>{' '}
                  or <span className="text-emerald-400 font-medium">Trusted (+30)</span> standing
                  unlocks market rebates, drydock discounts, priority charters, and signature faction
                  perks (Directorate customs pre-clearance &amp; bounties, Guild Vault dividends &amp; license discounts, Concord fabrication grants, Syndicate corsair truces, and Independent fuel &amp; salvage charters). Border nodes can experience{' '}
                  <span className="text-amber-300 font-medium">Border Skirmishes</span> that may flip frontier sovereignty between neighboring factions.
                </p>
              </div>
            </>
          )}

          {activeTab === 'SAVES_MILESTONES' && (
            <>
              <div className="p-4 rounded-xl bg-[#111113] border border-[#26262A] space-y-1.5">
                <h4 className="font-semibold text-zinc-100">
                  1. Four-Slot Voyage Archive &amp; Auto-Save
                </h4>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Starbound Frontier supports 4 independent save slots (Slot 1 through Slot 4)
                  saved locally in your browser. Your active slot auto-saves after every jump,
                  trade, upgrade, and encounter. Use the <span className="text-zinc-200 font-medium">Slots</span>{' '}
                  button in the Top Bar during flight to duplicate your voyage into another slot
                  before risky maneuvers or switch to another captain&apos;s career.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-[#111113] border border-[#26262A] space-y-1.5">
                <h4 className="font-semibold text-zinc-100">
                  2. Twelve Career Milestones &amp; Captain Titles
                </h4>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Every voyage tracks 12 Career Milestones across Commerce, Exploration &amp; Fleet,
                  Industry &amp; Guilds, and Security &amp; Combat—from completing your first trade
                  and accumulating 50,000 cr to holding all three licenses, visiting every star in
                  the sector, and breaking a Pirate Blockade. Each milestone unlocks a unique{' '}
                  <span className="text-amber-400 font-medium">Captain Title</span> (plus{' '}
                  <span className="text-amber-400 font-medium">Frontier Legend</span> at 12/12)
                  that you can equip on your Captain &amp; Vessel{' '}
                  <span className="text-zinc-200 font-medium">Career Milestones</span> tab.
                </p>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 bg-[#171719] border-t border-[#26262A] flex justify-end shrink-0">
          <button
            type="button"
            onClick={() => {
              soundFX.playClick();
              onClose();
            }}
            className="px-4 py-2 text-xs font-semibold bg-[#111113] text-zinc-100 rounded-lg hover:bg-[#171719] transition-colors"
          >
            Close Guide
          </button>
        </div>
      </div>
    </div>
  );
};
