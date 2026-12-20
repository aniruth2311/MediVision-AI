import React, { useState } from 'react';
import { BookOpen, Info } from 'lucide-react';
import { AnatomyScene } from '../../components/AnatomyScene';
import {
  ANATOMY_ORGANS,
  ANATOMY_SYSTEMS,
  type AnatomyOrgan,
  type AnatomySystemId,
} from '../../data/anatomyData';

export function AnatomyModule() {
  const [activeSystem, setActiveSystem] = useState<AnatomySystemId>('all');
  const [selectedOrgan, setSelectedOrgan] = useState<AnatomyOrgan>(ANATOMY_ORGANS[1]); // Heart default

  const filteredOrgans =
    activeSystem === 'all'
      ? ANATOMY_ORGANS
      : ANATOMY_ORGANS.filter((o) => o.system === activeSystem);

  const systemInfo = ANATOMY_SYSTEMS.find((s) => s.id === activeSystem) ?? ANATOMY_SYSTEMS[0];

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <div className="lg:col-span-8 space-y-4">
        <AnatomyScene
          activeSystem={activeSystem}
          selectedOrganId={selectedOrgan.id}
          onSelectOrgan={(organ) => setSelectedOrgan(organ)}
          onChangeSystem={(sys) => setActiveSystem(sys)}
        />

        <div className="rounded-2xl border border-[#d6d2c8] bg-[#f8f5ef] p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-['Plus_Jakarta_Sans'] text-[15px] font-bold text-[#1f2c27]">
              Structures ({filteredOrgans.length} shown · 12 total)
            </h3>
            <span className="text-[12px] text-[#53625d]">{systemInfo.name} view</span>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
            {filteredOrgans.map((organ) => {
              const active = organ.id === selectedOrgan.id;
              return (
                <button
                  key={organ.id}
                  type="button"
                  onClick={() => setSelectedOrgan(organ)}
                  className={`rounded-xl border px-3 py-2 text-left text-[12px] font-semibold transition-colors ${
                    active
                      ? 'border-[#285a4b] bg-[#e2efe7] text-[#1f4d3f]'
                      : 'border-[#dcd8ce] bg-[#f2eee6] text-[#32413c] hover:bg-[#e6e1d7]'
                  }`}
                >
                  {organ.name}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Organ Detail Inspector */}
      <aside className="lg:col-span-4 space-y-4">
        <div className="rounded-2xl border border-[#d6d2c8] bg-[#f8f5ef] p-6 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span
                className="inline-block rounded-md px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-white"
                style={{ backgroundColor: selectedOrgan.color }}
              >
                {selectedOrgan.system}
              </span>
              <h2 className="mt-2 font-['Plus_Jakarta_Sans'] text-[22px] font-bold text-[#1f2c27]">
                {selectedOrgan.name}
              </h2>
              <div className="text-[12px] italic text-[#5c6a65]">{selectedOrgan.latinName}</div>
            </div>
            <BookOpen className="h-5 w-5 text-[#285a4b] shrink-0" />
          </div>

          <p className="text-[14px] leading-relaxed text-[#42514c]">{selectedOrgan.description}</p>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 lg:grid-cols-1">
            {selectedOrgan.keyMetrics.map((m) => (
              <div
                key={m.label}
                className="flex items-center justify-between rounded-xl border border-[#e0dcd3] bg-[#f2eee6] px-3.5 py-2 text-[13px]"
              >
                <span className="text-[#56645f]">{m.label}</span>
                <span className="font-semibold text-[#1f2c27]">{m.value}</span>
              </div>
            ))}
          </div>

          <div>
            <h3 className="text-[12px] font-semibold uppercase tracking-wide text-[#4f5d58]">
              Primary Functions
            </h3>
            <ul className="mt-2 space-y-1.5 text-[13px] leading-relaxed text-[#42514c]">
              {selectedOrgan.primaryFunctions.map((fn) => (
                <li key={fn}>• {fn}</li>
              ))}
            </ul>
          </div>

          <div className="rounded-xl border border-[#c6dace] bg-[#e5f0e9] p-3.5 text-[12px] leading-relaxed text-[#225142]">
            <Info className="mr-1 inline h-4 w-4" />
            {selectedOrgan.clinicalNotes}
          </div>
        </div>
      </aside>
    </div>
  );
}
