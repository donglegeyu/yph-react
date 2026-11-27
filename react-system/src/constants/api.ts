// API 基础路径（通过 Vite 代理转发到后端 8081）
// 注意：store/app.ts 中的菜单/收藏/偏好等接口使用原生 fetch（不走 axios baseURL），
// 因此 API_ENDPOINTS 必须包含完整的 /api 前缀。
export const API_BASE = '/api'

// 后端服务 API（完整路径，原生 fetch 与 axios 均可直接使用）
export const API_ENDPOINTS = {
  // 认证
  AUTH_LOGIN: `${API_BASE}/auth/login`,

  // 材料管理
  MATERIALS: `${API_BASE}/materials`,
  MATERIAL_VIEWS: `${API_BASE}/material-views`,

  // 导航菜单
  NAV_MENUS: `${API_BASE}/nav-menus`,
  NAV_MENUS_BATCH: `${API_BASE}/nav-menus/batch`,
  NAV_MENUS_BATCH_STATUS: `${API_BASE}/nav-menus/batch-status`,
  CUSTOM_NAV_MENUS: `${API_BASE}/custom-nav-menus`,

  // 当前用户权限点（V2.1 §10：路由守卫/按钮显隐派生数据源）
  ME_PERMISSIONS: `${API_BASE}/sys/me/permissions`,

  // 收藏与视图
  FAVORITES: `${API_BASE}/favorites`,
  FAVORITES_MENU: `${API_BASE}/favorites/menu`,
  FAVORITES_SORT: `${API_BASE}/favorites/sort`,
  MENU_VIEWS: `${API_BASE}/menu-views`,

  // 用户偏好
  USER_PREFERENCES: `${API_BASE}/user-preferences`,

  // AI 智能助手（OpenAI 兼容网关配置 + 对话流式代理）
  AI_MODEL_CONFIGS: `${API_BASE}/ai-model-configs`,
  AI_CHAT_STREAM: `${API_BASE}/ai/chat/stream`,

  // 采购订单
  PURCHASE_ORDERS: `${API_BASE}/purchase-orders`,

  // 采购申请（招采中心>采购申请>常规采购）
  PURCHASE_APPLICATIONS: `${API_BASE}/purchase-applications`,

  // 标签
  TAGS: `${API_BASE}/tags`,

  // 施工申请
  CONSTRUCTION_APPLICATIONS: `${API_BASE}/construction-applications`,
  CONSTRUCTION_VIEWS: `${API_BASE}/construction-views`,

  // 工匠查询
  CRAFTSMEN: `${API_BASE}/craftsmen`,
  CRAFTSMEN_CHECK_IDCARD: `${API_BASE}/craftsmen/check-idcard`,
  CRAFTSMAN_VIEWS: `${API_BASE}/craftsman-views`,

  // 工匠申请
  CRAFTSMAN_APPLICATIONS: `${API_BASE}/craftsman-applications`,
  CRAFTSMAN_APPLICATION_VIEWS: `${API_BASE}/craftsman-application-views`,

  // 安检结果查询
  SECURITY_CHECKS: `${API_BASE}/security-checks`,

  // 审批中心
  APPROVAL_VIEWS: `${API_BASE}/approval-views`,

  // 域管理
  DOMAINS: `${API_BASE}/sys/domains`,
  DOMAIN_MENUS: `${API_BASE}/sys/domain-menus`,
  DOMAIN_MENUS_BATCH: `${API_BASE}/sys/domain-menus/batch`,
  DATA_PERMISSIONS: `${API_BASE}/sys/data-permissions`,
  DATA_PERMISSIONS_BATCH: `${API_BASE}/sys/data-permissions/batch`,

  // 用户管理
  SYS_USERS: `${API_BASE}/sys/users`,

  // 配置诊断器「为什么看不到」（V2.1 §4.6）
  PERMISSION_DIAGNOSE: `${API_BASE}/sys/permission-diagnose`,

  // 用户管理页视图（复用 menu_view 表，pageType=user-management）
  SYS_USER_VIEWS: `${API_BASE}/sys-user-views`,

  // 部门管理
  SYS_DEPTS: `${API_BASE}/sys/depts`,

  // 角色管理
  SYS_ROLES: `${API_BASE}/sys/roles`,

  // 授权主体泛化（部门挂角色，V2.1 §4.3）
  SYS_GRANTS: `${API_BASE}/sys-grants`,
  DATA_PERMISSION_PREVIEW: `${API_BASE}/data-permission/preview`,

  // 后端数据管理（只读查看表结构与表间关系）
  DB_META_SUMMARY: `${API_BASE}/sys/db-meta/summary`,
  DB_META_TABLES: `${API_BASE}/sys/db-meta/tables`,
  DB_META_RELATIONS: `${API_BASE}/sys/db-meta/relations`,
  DB_META_REFRESH: `${API_BASE}/sys/db-meta/refresh`,

  // 技能管理
  SKILLS: `${API_BASE}/skills`,

  // 课件管理
  COURSEWARES: `${API_BASE}/coursewares`,

  // 题库管理
  QUESTION_BANKS: `${API_BASE}/question-banks`,

  // 课程管理
  COURSES: `${API_BASE}/courses`,

  // 培训任务管理
  TRAINING_TASKS: `${API_BASE}/training-tasks`,

  // 品质反馈
  QUALITY_FEEDBACKS: `${API_BASE}/quality-feedbacks`,

  // 证件类型图片库
  CERTIFICATE_IMAGES: `${API_BASE}/certificate-images`,

  // 证件类型字典
  CERTIFICATE_TYPES: `${API_BASE}/certificate-types`,

  // 文件上传
  FILE_UPLOAD: `${API_BASE}/files/upload`,

  // 服务商列表（后端就绪后替换 mock）
  SERVICE_PROVIDERS: `${API_BASE}/service-providers`,

  // 页面生成器
  PAGE_DEFINITIONS: `${API_BASE}/page-definitions`,
  PAGE_DEFINITION_SAVE: `${API_BASE}/page-definitions/save`,
  META_OPTIONS: `${API_BASE}/meta/options`,
  DYNAMIC_PAGES: `${API_BASE}/dynamic/pages`,
  // 动态数据查询（按 tableName 分页查询业务数据）
  DYNAMIC_QUERY: `${API_BASE}/dynamic/query`,
  // 动态数据保存（新增/编辑，POST body: { table, id, data, operator }）
  DYNAMIC_SAVE: `${API_BASE}/dynamic/save`,
  // 动态数据删除（逻辑删除，DELETE ?table=&id=）
  DYNAMIC_DELETE: `${API_BASE}/dynamic/delete`,

  // 消息通知（站内信）
  NOTIFY_TEMPLATES: `${API_BASE}/notify-templates`,
  NOTIFY_MESSAGES: `${API_BASE}/notify-messages`,
  NOTIFY_MESSAGES_MY: `${API_BASE}/notify-messages/my`,
  NOTIFY_MESSAGES_UNREAD_COUNT: `${API_BASE}/notify-messages/unread-count`,
  NOTIFY_MESSAGES_READ_ALL: `${API_BASE}/notify-messages/read-all`,
  NOTIFY_MESSAGES_SEND: `${API_BASE}/notify-messages/send`,
} as const

// 图标服务 API
export const ICON_API = {
  BASE: '/api/icons',
} as const

// API 响应状态码
export const API_CODES = {
  SUCCESS: 200,
  NOT_FOUND: 404,
  SERVER_ERROR: 500,
  UNAUTHORIZED: 401,
} as const
