// ============================================
// Catalog types - khớp với src/shared/catalog/*.json
// Đây là nguồn dữ liệu duy nhất cho "kiểu hành vi" (kind) và danh mục thành phần.
// Backend có enum tương ứng: SystemDesign.Domain.Enums.ComponentKind
// ============================================

/** Kiểu hành vi của một thành phần. Engine mô phỏng chỉ quan tâm tới kind, không quan tâm tên sản phẩm. */
export const COMPONENT_KIND_IDS = [
  'trafficSource',
  'dns',
  'cdn',
  'loadBalancer',
  'apiGateway',
  'server',
  'serverGroup',
  'worker',
  'serverlessFunction',
  'relationalDb',
  'documentDb',
  'keyValueDb',
  'wideColumnDb',
  'cache',
  'queue',
  'pubSub',
  'eventStream',
  'objectStorage',
  'searchEngine',
  'analytics',
  'externalApi',
] as const;

export type ComponentKindId = (typeof COMPONENT_KIND_IDS)[number];

/** Vai trò tổng quát của kind trong luồng request */
export type KindRole = 'source' | 'router' | 'compute' | 'data' | 'messaging' | 'external';

/** Category cũ (5 nhóm) - còn dùng cho phân tích tĩnh ở backend, xuất k6 và prompt AI */
export type LegacyCategory = 'Entry Point' | 'Traffic Manager' | 'Compute' | 'Storage' | 'Middleware';

/** Định nghĩa một tham số tài nguyên. Mọi tham số đều là số để backend map thẳng sang Dictionary<string, double>. */
export interface ParamDefinition {
  key: string;
  label: string;
  /** Nhóm hiển thị trong panel: Compute, Memory, Limits, Scaling, Load, General */
  group: string;
  default: number;
  min: number;
  max?: number;
  step?: number;
  unit?: string;
  integer?: boolean;
  /** Hiển thị ngay trên thẻ node */
  headline?: boolean;
  help?: string;
}

export interface KindDefinition {
  id: ComponentKindId;
  label: string;
  role: KindRole;
  legacyCategory: LegacyCategory;
  /** Tên icon trong iconRegistry */
  icon: string;
  params: ParamDefinition[];
}

export interface CatalogGroup {
  id: string;
  label: string;
}

export interface CatalogSection {
  id: string;
  label: string;
}

/** Một mục trong thư viện: tên sản phẩm cụ thể + kind + giá trị mặc định ghi đè */
export interface CatalogComponent {
  id: string;
  label: string;
  kind: ComponentKindId;
  group: string;
  section: string;
  icon?: string;
  params?: Record<string, number>;
}

/** Giá trị tham số của một node: key -> số */
export type ParamValues = Record<string, number>;

/** MIME type cho dữ liệu kéo thả từ thư viện: giá trị là id của mục catalog */
export const LIBRARY_DRAG_MIME = 'application/x-sdp-component';
