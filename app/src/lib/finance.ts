import { PARKING_SPACE_M2, type Finance } from '../engine';

export interface FinField { key: keyof Finance; label: string; step: number; min: number; max: number }

export const FIN_FIELDS: FinField[] = [
  { key: 'costPerM2', label: 'تكلفة البناء للمتر (شيكل)', step: 50, min: 0, max: 50_000 },
  { key: 'pricePerM2', label: 'سعر بيع المتر (شيكل)', step: 50, min: 0, max: 100_000 },
  { key: 'efficiencyPct', label: 'كفاءة المساحة القابلة للبيع (%)', step: 1, min: 40, max: 100 },
  { key: 'landPerM2', label: 'سعر متر الأرض (شيكل)', step: 50, min: 0, max: 100_000 },
  { key: 'permitPerM2', label: 'رسوم الترخيص والنقابة (شيكل/م² بناء)', step: 5, min: 0, max: 5_000 },
  { key: 'engineeringPct', label: 'أتعاب التصميم والإشراف (% من الأعمال)', step: 0.5, min: 0, max: 30 },
  { key: 'contingencyPct', label: 'احتياطي طوارئ (% من الأعمال)', step: 0.5, min: 0, max: 50 },
  { key: 'parkingCostPerM2', label: `تكلفة متر المواقف/التسوية (شيكل، ${PARKING_SPACE_M2} م² للموقف)`, step: 50, min: 0, max: 50_000 },
];
