import type { BuildSnapshot } from '../hardware/BuildState';

export interface GuidanceInput {
  readonly build: BuildSnapshot;
  readonly inventory: readonly string[];
  readonly pendingDeliveries: readonly string[];
  readonly panelOpen: boolean;
  readonly powered: boolean;
  readonly osBooted: boolean;
  readonly benchScore: number;
  readonly benchMaxTemp: number;
  readonly benchOrderMet: boolean;
  readonly delivered: boolean;
}

export interface GuidanceStep {
  readonly id:
    | 'shop'
    | 'delivery'
    | 'loosen'
    | 'open-panel'
    | 'motherboard'
    | 'mb-screws'
    | 'cpu'
    | 'paste'
    | 'cooler'
    | 'cooler-screws'
    | 'ram'
    | 'storage'
    | 'm2-screw'
    | 'gpu'
    | 'gpu-screw'
    | 'psu'
    | 'psu-screws'
    | 'cables'
    | 'close-panel'
    | 'tighten-panel'
    | 'power'
    | 'post'
    | 'bench'
    | 'review'
    | 'deliver'
    | 'done';
  readonly text: string;
}

const STEPS: Record<GuidanceStep['id'], string> = {
  shop: 'Abre el monitor → TIENDA → compra el cable 24-pin necesario. No hace falta más dinero.',
  delivery: 'En la bandeja hay una caja física de entrega. Ábrela y coge el cable 24-pin.',
  loosen: 'Mantén LMB sobre los dos tornillos cautivos del vidrio para aflojarlos.',
  'open-panel': 'Ya están libres. Pulsa E en el vidrio para abrir el panel.',
  motherboard: 'Coge la placa base de la bandeja y colócala sobre los separadores.',
  'mb-screws': 'Atornilla los cuatro tornillos de placa base, uno por esquina, manteniendo LMB.',
  cpu: 'Abre la palanca del socket, asienta la CPU y ciérrala. Alinéala antes.',
  paste: 'Coge la jeringa y aplica una gota de pasta sobre el centro de la CPU.',
  cooler: 'Monta la torre sobre el IHS. No conectes el cooler todavía sin pasta.',
  'cooler-screws': 'Aprieta los dos tornillos con muelle del disipador, alternando un poco de cada.',
  ram: 'Inserta los dos módulos DDR5 en DIMM_A2 y DIMM_B2 hasta oír el clic.',
  storage: 'Instala el SSD M.2 en la ranura entre la CPU y la GPU.',
  'm2-screw': 'Atornilla el pequeño tornillo del M.2, sin forzarlo.',
  gpu: 'Inserta la GPU en PCIe x16. Las aspas quedan mirando hacia el vidrio.',
  'gpu-screw': 'Sujeta el bracket trasero con un tornillo para que la GPU no baile.',
  psu: 'Coloca la fuente en la bahía inferior con el panel modular accesible.',
  'psu-screws': 'Atornilla los cuatro puntos de la fuente, cruzando sujeciones.',
  cables: 'Conecta 24-pin a placa, EPS 8-pin a CPU y PCIe 8-pin a GPU. Enrolla el sobrante en el canal de gestión.',
  'close-panel': 'Cierra el vidrio con cuidado. No aprietes cables entre el vidrio y la chapa.',
  'tighten-panel': 'Aprieta los dos tornillos cautivos del panel. Ya queda sujeto todo el chasis.',
  power: 'Pulsa el botón físico de encendido. Escucha el POST antes de tocar algo.',
  post: 'Deja que completa el POST en el monitor físico. Espera el handoff al sistema.',
  bench: 'Desde el monitor abre SISTEMA y ejecuta estrés de 14 s. Superen 4.200 puntos sin pasar de 96 °C.',
  review: 'El benchmark terminó. Comprueba la mecánica y los requisitos restantes en el checklist.',
  deliver: 'Todo cumple. Pulsa ENTREGAR EQUIPO en el monitor: +460 CR y reputación.',
  done: 'Orden entregada y dinero cobrado. Puedes abrir las otras aplicaciones del monitor.',
};

export function getGuidance(input: GuidanceInput): GuidanceStep {
  if (input.delivered) return { id: 'done', text: STEPS.done };
  const build = input.build;
  const ownsCable = build.cables.atx24 || input.inventory.includes('cable-atx24');
  if (!ownsCable) {
    if (input.pendingDeliveries.includes('cable-atx24')) return { id: 'delivery', text: STEPS.delivery };
    return { id: 'shop', text: STEPS.shop };
  }
  const allInternals = Boolean(
    build.motherboardId &&
      build.cpuId &&
      build.coolerId &&
      build.gpuId &&
      build.psuId &&
      build.storageIds.length > 0 &&
      build.ramIds.length >= 2,
  );
  if (build.panelScrews > 0 && !allInternals && input.pendingDeliveries.length === 0) {
    return { id: 'loosen', text: STEPS.loosen };
  }
  if (!input.panelOpen && !allInternals) return { id: 'open-panel', text: STEPS['open-panel'] };
  if (!build.motherboardId) return { id: 'motherboard', text: STEPS.motherboard };
  if (build.motherboardScrews < 4) return { id: 'mb-screws', text: STEPS['mb-screws'] };
  if (!build.cpuId) return { id: 'cpu', text: STEPS.cpu };
  if (!build.pasteApplied) return { id: 'paste', text: STEPS.paste };
  if (!build.coolerId) return { id: 'cooler', text: STEPS.cooler };
  if (build.coolerScrews < 2) return { id: 'cooler-screws', text: STEPS['cooler-screws'] };
  if (build.ramIds.length < 2) return { id: 'ram', text: STEPS.ram };
  if (build.storageIds.length === 0) return { id: 'storage', text: STEPS.storage };
  if (!build.m2Screw) return { id: 'm2-screw', text: STEPS['m2-screw'] };
  if (!build.gpuId) return { id: 'gpu', text: STEPS.gpu };
  if (!build.gpuScrew) return { id: 'gpu-screw', text: STEPS['gpu-screw'] };
  if (!build.psuId) return { id: 'psu', text: STEPS.psu };
  if (build.psuScrews < 4) return { id: 'psu-screws', text: STEPS['psu-screws'] };
  if (!build.cables.atx24 || !build.cables.eps8 || !build.cables.pcie8) return { id: 'cables', text: STEPS.cables };
  if (input.panelOpen) return { id: 'close-panel', text: STEPS['close-panel'] };
  if (build.panelScrews < 2) return { id: 'tighten-panel', text: STEPS['tighten-panel'] };
  if (!input.powered) return { id: 'power', text: STEPS.power };
  if (!input.osBooted) return { id: 'post', text: STEPS.post };
  if (input.benchScore < 4200 || input.benchMaxTemp > 96) return { id: 'bench', text: STEPS.bench };
  if (!input.benchOrderMet) return { id: 'review', text: STEPS.review };
  return { id: 'deliver', text: STEPS.deliver };
}
