export type LengthUnit = 'mm' | 'cm' | 'm' | 'in' | 'ft';
export type VolumeUnit = 'm3' | 'ft3';
export type GrainDirection = 'length' | 'width' | 'none';
export type SpecClassification = 'reference' | 'certified';
export type Language = 'en' | 'ar';
export type NumeralSystem = 'western' | 'arabic';
export type ThemeMode = 'light' | 'dark';

export interface TimberSpecies {
  id: string;
  commonName: string;
  scientificName: string;
  localNames: string[];
  originCountry: string;
  distribution: string;
  classification: 'Hardwood' | 'Softwood';
  avgDensityKgM3: number;
  densityRangeKgM3: [number, number];
  jankaHardnessN?: number;
  moistureContentPct: number;
  shrinkageRadialPct: number;
  shrinkageTangentialPct: number;
  durabilityClass: string;
  naturalColor: string;
  grainCharacteristics: string;
  texture: string;
  workability: string;
  dryingCharacteristics: string;
  applications: string[];
  imageUrl?: string;
  technicalReferences: string;
  specStatus: SpecClassification;
  customSpecs?: Record<string, string>;
  notes: string;
  updatedAt: string;
}

export type PlywoodType =
  | 'Softwood'
  | 'Hardwood'
  | 'Birch'
  | 'Marine'
  | 'Film-faced'
  | 'Flexible'
  | 'Structural'
  | 'Decorative';

export interface PlywoodProduct {
  id: string;
  productName: string;
  productCode: string;
  manufacturer: string;
  originCountry: string;
  supplier: string;
  imageUrl?: string;
  plywoodType: PlywoodType;
  woodSpecies: string;
  faceVeneer: string;
  coreMaterial: string;
  glueClass: string;
  moistureResistance: string;
  thicknessMm: number;
  widthMm: number;
  lengthMm: number;
  isCustomDimension?: boolean;
  weightPerSheetKg: number;
  densityKgM3: number;
  surfaceQuality: string;
  grade: string;
  pricePerSheet: number | null;
  currency: string;
  notes: string;
  technicalDocRef: string;
  updatedAt: string;
}

export type IndustrialPanelCategory =
  | 'MDF'
  | 'HDF'
  | 'Particleboard'
  | 'Chipboard'
  | 'OSB'
  | 'Plywood'
  | 'HPL'
  | 'Compact Laminate'
  | 'Acrylic'
  | 'Veneered'
  | 'Melamine'
  | 'Solid Surface'
  | 'Custom';

export interface IndustrialPanel {
  id: string;
  materialCode: string;
  productName: string;
  category: IndustrialPanelCategory;
  manufacturer: string;
  origin: string;
  supplier: string;
  imageUrl?: string;
  thicknessMm: number;
  widthMm: number;
  lengthMm: number;
  weightKg: number;
  densityKgM3: number;
  surfaceType: string;
  coreType: string;
  color: string;
  colorCode: string;
  texture: string;
  grainDirection: GrainDirection;
  pricePerSheet: number | null;
  currency: string;
  technicalSpecs: string;
  isCustom?: boolean;
  updatedAt: string;
}

export interface MaterialLayer {
  id: string;
  position: number;
  materialRefId?: string;
  materialType: string;
  name: string;
  manufacturer: string;
  thicknessMm: number;
  adhesiveThicknessMm: number;
  densityKgM3: number;
  surfaceCharacteristics: string;
  costPerSqm: number | null;
  notes: string;
}

export interface LayeredMaterialTemplate {
  id: string;
  name: string;
  code: string;
  description: string;
  layers: MaterialLayer[];
  sheetWidthMm: number;
  sheetLengthMm: number;
  createdAt: string;
  updatedAt: string;
}

export type SheetStatus =
  | 'full'
  | 'partial'
  | 'remnant'
  | 'reserved'
  | 'consumed'
  | 'damaged';

export interface SheetInventoryItem {
  id: string;
  sheetCode: string;
  materialId: string;
  materialName: string;
  widthMm: number;
  lengthMm: number;
  thicknessMm: number;
  quantity: number;
  color: string;
  grainDirection: GrainDirection;
  supplier: string;
  purchasePrice: number | null;
  location: string;
  status: SheetStatus;
  isCustomDimension?: boolean;
  updatedAt: string;
}

export type EdgeSide = 'north' | 'south' | 'east' | 'west';

export interface EdgeSpec {
  enabled: boolean;
  thicknessMm: number;
  material: string;
  color: string;
  productCode: string;
  pricePerMeter: number | null;
}

export interface CutListPart {
  id: string;
  partCode: string;
  partName: string;
  projectId: string;
  materialId: string;
  materialName: string;
  widthMm: number;
  lengthMm: number;
  thicknessMm: number;
  quantity: number;
  grainDirection: GrainDirection;
  canRotate: boolean;
  edges: Record<EdgeSide, EdgeSpec>;
  surfaceDirection: string;
  color: string;
  cuttingAllowanceMm: number;
  machiningAllowanceMm: number;
  notes: string;
}

export type OffcutStatus = 'available' | 'reserved' | 'consumed' | 'damaged';

export interface OffcutHistoryEntry {
  date: string;
  action: string;
  projectId?: string;
  note: string;
}

export interface OffcutItem {
  id: string;
  offcutCode: string;
  originalSheetId: string;
  materialId: string;
  materialName: string;
  widthMm: number;
  lengthMm: number;
  thicknessMm: number;
  grainDirection: GrainDirection;
  color: string;
  location: string;
  createdAt: string;
  status: OffcutStatus;
  history: OffcutHistoryEntry[];
}

export type OptimizationAlgorithm =
  | 'maxrects-bssf'
  | 'maxrects-baf'
  | 'guillotine'
  | 'ffd';

export interface DefectZone {
  id: string;
  sheetIndex: number;
  x: number;
  y: number;
  width: number;
  height: number;
  label?: string;
}

export interface SheetMargins {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface OptimizationInput {
  projectId: string;
  algorithm: OptimizationAlgorithm;
  sheetWidthMm: number;
  sheetLengthMm: number;
  kerfMm: number;
  margins: SheetMargins;
  allowRotation: boolean;
  respectGrain: boolean;
  useOffcutsFirst: boolean;
  minOffcutWidthMm: number;
  minOffcutLengthMm: number;
  defectZones: DefectZone[];
  parts: CutListPart[];
  availableOffcuts: OffcutItem[];
}

export interface PlacedPart {
  instanceId: string;
  partId: string;
  partCode: string;
  partName: string;
  materialId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotated: boolean;
  grainDirection: GrainDirection;
  canRotate: boolean;
  color: string;
  cutSequence?: number;
}

export interface RemainingRect {
  x: number;
  y: number;
  width: number;
  height: number;
  areaMm2: number;
}

export interface CutLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  stage: number;
  orientation: 'horizontal' | 'vertical';
}

export interface SheetLayout {
  sheetIndex: number;
  sourceType: 'new-sheet' | 'offcut';
  sourceId?: string;
  sourceLabel: string;
  widthMm: number;
  lengthMm: number;
  margins: SheetMargins;
  kerfMm: number;
  placedParts: PlacedPart[];
  defectZones: DefectZone[];
  remainingOffcuts: RemainingRect[];
  cutSequenceLines: CutLine[];
  usedAreaMm2: number;
  wasteAreaMm2: number;
  efficiencyPct: number;
}

export interface ImpossiblePart {
  partId: string;
  partCode: string;
  partName: string;
  reason: string;
}

export interface OptimizationResult {
  id: string;
  projectId: string;
  algorithm: OptimizationAlgorithm;
  createdAt: string;
  sheetsRequired: number;
  newSheetsCount: number;
  offcutsUsedCount: number;
  totalMaterialAreaMm2: number;
  usedAreaMm2: number;
  wasteAreaMm2: number;
  wastePct: number;
  efficiencyPct: number;
  layouts: SheetLayout[];
  impossibleParts: ImpossiblePart[];
  executionTimeMs: number;
}

export interface SupplierRecord {
  id: string;
  name: string;
  country: string;
  contactEmail: string;
  phone: string;
  categories: string[];
  leadTimeDays: number;
  notes: string;
}

export type ProjectStatus = 'draft' | 'active' | 'in-production' | 'completed' | 'archived';

export interface ProjectExpense {
  id: string;
  label: string;
  amount: number;
}

export interface ProjectVersionSnapshot {
  id: string;
  projectId: string;
  versionNumber: number;
  label: string;
  createdAt: string;
  summary: {
    partCount: number;
    totalPieceQty: number;
    materialIds: string[];
    estimatedTotalCost: number | null;
  };
  snapshotData: {
    project: Omit<ProjectRecord, 'version'>;
    parts: CutListPart[];
  };
}

export interface ProjectRecord {
  id: string;
  projectCode: string;
  name: string;
  client: string;
  description: string;
  status: ProjectStatus;
  createdAt: string;
  updatedAt: string;
  version: number;
  currency: string;
  edgeWastePct: number;
  materialWasteAllowancePct: number;
  adhesiveCostPerSqm: number;
  processingCostPerSheet: number;
  additionalExpenses: ProjectExpense[];
  notes: string;
  attachments: { id: string; name: string; type: string; sizeBytes: number; addedAt: string }[];
}

export interface CostRecord {
  id: string;
  projectId: string;
  pricingModel: 'per-sheet' | 'per-area' | 'per-volume';
  materialCost: number;
  wasteAllowanceCost: number;
  edgeBandingCost: number;
  adhesiveCost: number;
  processingCost: number;
  additionalExpensesCost: number;
  totalCost: number;
  missingPriceWarnings: string[];
  calculatedAt: string;
}

export interface SyncHistoryRecord {
  id: string;
  timestamp: string;
  repo: string;
  branch: string;
  path: string;
  direction: 'push' | 'pull';
  status: 'success' | 'conflict' | 'error';
  commitSha?: string;
  message: string;
}

export interface AppSettings {
  id: 'app_settings';
  language: Language;
  numerals: NumeralSystem;
  theme: ThemeMode;
  defaultUnit: LengthUnit;
  defaultKerfMm: number;
  defaultCurrency: string;
  companyName: string;
  githubRepo?: string;
  githubBranch?: string;
  githubBackupPath?: string;
}

export type ModuleRoute =
  | 'dashboard'
  | 'timber-db'
  | 'timber-calc'
  | 'plywood-db'
  | 'panels-db'
  | 'layered-materials'
  | 'sheet-stock'
  | 'projects'
  | 'cut-list'
  | 'optimization'
  | 'identification'
  | 'edge-banding'
  | 'offcuts'
  | 'costing'
  | 'reports'
  | 'clients'
  | 'deployment'
  | 'settings';
