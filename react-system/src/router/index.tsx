/* eslint-disable react-refresh/only-export-components */
import { createBrowserRouter, Navigate, useRouteError, type RouteObject } from 'react-router-dom'
import MainLayout from '@/components/layout/MainLayout'
import RequireAuth from '@/components/RequireAuth'
import { lazy } from 'react'

function RouteErrorBoundary() {
  const error = useRouteError()
  return (
    <div style={{ padding: '48px', textAlign: 'center' }}>
      <h2 style={{ fontSize: 18, color: 'rgba(0,0,0,0.88)', marginBottom: 12 }}>页面出错了</h2>
      <p style={{ fontSize: 14, color: 'rgba(0,0,0,0.45)' }}>{String(error)}</p>
    </div>
  )
}

const LoginView = lazy(() => import('@/pages/common/LoginView'))
const BuildingView = lazy(() => import('@/components/layout/BuildingView'))

const MaterialCreate = lazy(() => import('@/pages/create/MaterialCreate'))
const MaterialDetail = lazy(() => import('@/pages/detail/MaterialDetail'))
const MaterialList = lazy(() => import('@/pages/list/MaterialList'))
const TagListView = lazy(() => import('@/pages/common/TagListView'))
const CategoryListView = lazy(() => import('@/pages/common/CategoryListView'))
const BrandListView = lazy(() => import('@/pages/common/BrandListView'))
const MenuManagement = lazy(() => import('@/pages/common/MenuManagement'))
const DomainForm = lazy(() => import('@/pages/form/DomainForm'))
const DomainManagement = lazy(() => import('@/pages/common/DomainManagement'))
const UserManagement = lazy(() => import('@/pages/common/UserManagement'))
const ModelManagement = lazy(() => import('@/pages/common/ModelManagement'))
const UserDetail = lazy(() => import('@/pages/common/UserDetail'))
const OrganizationManagement = lazy(() =>
  import('@/pages/common/OrganizationManagement').then((m) => ({ default: m.OrganizationManagement })),
)
const RoleManagement = lazy(() => import('@/pages/common/RoleManagement'))
const PermissionQuery = lazy(() =>
  import('@/pages/common/PermissionQuery').then((m) => ({ default: m.PermissionQuery })),
)
const JiuHaoHang = lazy(() => import('@/pages/common/JiuHaoHang'))
const ConstructionList = lazy(() => import('@/pages/common/ConstructionList'))
const CraftsmanQuery = lazy(() => import('@/pages/common/CraftsmanQuery'))
const CraftsmanDetail = lazy(() => import('@/pages/common/CraftsmanDetail'))
const CraftsmanForm = lazy(() => import('@/pages/common/CraftsmanForm'))
const CraftsmanApplication = lazy(() => import('@/pages/common/CraftsmanApplication'))
const CraftsmanApplicationDetail = lazy(() => import('@/pages/common/CraftsmanApplicationDetail'))
const ConstructionApplicationList = lazy(() => import('@/pages/common/ConstructionApplicationList'))
const PurchaseDemandCreate = lazy(() => import('@/pages/purchase/PurchaseDemandCreate'))
const PurchaseDemandDetail = lazy(() => import('@/pages/purchase/PurchaseDemandDetail'))
const PurchaseDemandList = lazy(() => import('@/pages/purchase/PurchaseDemandList'))
const PurchaseOrderCreate = lazy(() => import('@/pages/purchase/PurchaseOrderCreate'))
const PurchaseOrderDetail = lazy(() => import('@/pages/purchase/PurchaseOrderDetail'))
const PurchaseMinOrder = lazy(() => import('@/pages/purchase/PurchaseMinOrder'))
const PurchaseMinAcceptancePeriod = lazy(() => import('@/pages/purchase/PurchaseMinAcceptancePeriod'))
const PurchaseReturnAddress = lazy(() => import('@/pages/purchase/PurchaseReturnAddress'))
const PurchasePrice = lazy(() => import('@/pages/purchase/PurchasePrice'))
const PurchasePriceApply = lazy(() => import('@/pages/purchase/PurchasePriceApply'))
const SalesRebateQuery = lazy(() => import('@/pages/purchase/SalesRebateQuery'))
const SalesRebateApply = lazy(() => import('@/pages/purchase/SalesRebateApply'))
const PurchaseContract = lazy(() => import('@/pages/purchase/PurchaseContract'))
const PurchaseReturn = lazy(() => import('@/pages/purchase/PurchaseReturn'))
const PurchaseReturnReview = lazy(() => import('@/pages/purchase/PurchaseReturnReview'))
const PurchaseReturnAgent = lazy(() => import('@/pages/purchase/PurchaseReturnAgent'))
const PurchaseReturnBK = lazy(() => import('@/pages/purchase/PurchaseReturnBK'))
const QrcodeApply = lazy(() => import('@/pages/purchase/QrcodeApply'))
const StatementManage = lazy(() => import('@/pages/purchase/StatementManage'))
const StatementManageBK = lazy(() => import('@/pages/purchase/StatementManageBK'))
const AutoReconcileConfig = lazy(() => import('@/pages/purchase/AutoReconcileConfig'))
const NonAutoReconcileConfig = lazy(() => import('@/pages/purchase/NonAutoReconcileConfig'))
const InvoiceManage = lazy(() => import('@/pages/purchase/InvoiceManage'))
const InvoiceManageBK = lazy(() => import('@/pages/purchase/InvoiceManageBK'))
const AdvancePayment = lazy(() => import('@/pages/purchase/AdvancePayment'))
const ShopStatement = lazy(() => import('@/pages/purchase/ShopStatement'))
const CostDeductionConfig = lazy(() => import('@/pages/purchase/CostDeductionConfig'))
const CostDeductionAdjust = lazy(() => import('@/pages/purchase/CostDeductionAdjust'))
const RegularPurchaseList = lazy(() => import('@/pages/purchase/RegularPurchaseList'))
const RegularPurchaseCreate = lazy(() => import('@/pages/purchase/RegularPurchaseCreate'))
const SecurityCheckQuery = lazy(() => import('@/pages/common/SecurityCheckQuery'))
const SecurityCheckDetail = lazy(() => import('@/pages/common/SecurityCheckDetail'))
const SkillManagement = lazy(() => import('@/pages/common/SkillManagement'))
const CoursewareManage = lazy(() => import('@/pages/common/CoursewareManage'))
const QuestionBankList = lazy(() => import('@/pages/common/QuestionBankList'))
const CourseManage = lazy(() => import('@/pages/common/CourseManage'))
const TrainingTaskList = lazy(() => import('@/pages/common/TrainingTaskList'))
const QualityFeedbackList = lazy(() => import('@/pages/common/QualityFeedbackList'))
const BackendDataManagement = lazy(() => import('@/pages/common/BackendDataManagement'))
const PageGenerator = lazy(() => import('@/pages/generator/PageGenerator'))
const PageGeneratorEdit = lazy(() => import('@/pages/generator/PageGeneratorEdit'))
const DynamicListPage = lazy(() => import('@/pages/common/DynamicListPage'))
const DynamicDetailPage = lazy(() => import('@/pages/common/DynamicDetailPage'))
const DynamicFormPage = lazy(() => import('@/pages/common/DynamicFormPage'))

const ApprovalTodo = lazy(() => import('@/pages/approval/ApprovalTodo').then((m) => ({ default: m.ApprovalTodo })))
const ApprovalMine = lazy(() => import('@/pages/approval/ApprovalMine'))
const MyApply = lazy(() => import('@/pages/approval/MyApply'))
const ApprovalDone = lazy(() => import('@/pages/approval/ApprovalDone'))
const ApprovalCc = lazy(() => import('@/pages/approval/ApprovalCc'))
const ApprovalStart = lazy(() => import('@/pages/approval/ApprovalStart'))
const ApprovalProcessAdmin = lazy(() => import('@/pages/approval/ApprovalProcessAdmin'))
const ProcessDesigner = lazy(() => import('@/pages/approval/designer/ProcessDesigner').then((m) => ({ default: m.ProcessDesigner })))
const BusinessBindingAdmin = lazy(() => import('@/pages/approval/BusinessBindingAdmin'))
const ApprovalStats = lazy(() => import('@/pages/approval/ApprovalStats'))
const ApprovalInstanceDetail = lazy(() =>
  import('@/pages/approval/ApprovalInstanceDetail').then((m) => ({ default: m.ApprovalInstanceDetail })),
)
const SalesDashboard = lazy(() => import('@/pages/home/SalesDashboard'))
const StockInDetail = lazy(() => import('@/pages/purchase/StockInDetail'))
const MessageCenter = lazy(() =>
  import('@/pages/common/MessageCenter').then((m) => ({ default: m.MessageCenter })),
)
const NotifyTemplateManagement = lazy(() =>
  import('@/pages/common/NotifyTemplateManagement').then((m) => ({ default: m.NotifyTemplateManagement })),
)

const routes: RouteObject[] = [
  {
    path: '/login',
    element: <LoginView />,
    errorElement: <RouteErrorBoundary />,
  },
  {
    path: '/preview/stock-in',
    element: <StockInDetail />,
    errorElement: <RouteErrorBoundary />,
  },
  {
    path: '/',
    element: <RequireAuth><MainLayout /></RequireAuth>,
    errorElement: <RouteErrorBoundary />,
    children: [
      { index: true, element: <Navigate to="/home" replace /> },
      { path: 'home', element: <SalesDashboard /> },
      { path: 'building', element: <BuildingView /> },
      { path: 'materials/create', element: <MaterialCreate /> },
      { path: 'materials/:id', element: <MaterialDetail /> },
      { path: 'materials', element: <MaterialList /> },
      { path: 'construction-library', element: <ConstructionList /> },
      { path: 'craftsman-search', element: <CraftsmanQuery /> },
      { path: 'craftsman-search/create', element: <CraftsmanForm /> },
      { path: 'craftsman-search/:id/edit', element: <CraftsmanForm /> },
      { path: 'craftsman-search/:id', element: <CraftsmanDetail /> },
      { path: 'craftsman-application', element: <CraftsmanApplication /> },
      { path: 'craftsman-application/create', element: <CraftsmanForm /> },
      { path: 'craftsman-application/:id/edit', element: <CraftsmanForm /> },
      { path: 'craftsman-application/:id', element: <CraftsmanApplicationDetail /> },
      { path: 'construction-apply', element: <ConstructionApplicationList /> },
      { path: 'tag-list', element: <TagListView /> },
      { path: 'category-list', element: <CategoryListView /> },
      { path: 'brand-list', element: <BrandListView /> },
      { path: 'menu-management', element: <MenuManagement /> },
      { path: 'domain-manage/create', element: <DomainForm /> },
      { path: 'domain-manage/:id', element: <DomainForm /> },
      { path: 'domain-manage', element: <DomainManagement /> },
      { path: 'user-management', element: <UserManagement /> },
      { path: 'user-management/:id', element: <UserDetail /> },
      { path: 'organization-management', element: <OrganizationManagement /> },
      { path: 'role-management', element: <RoleManagement /> },
      { path: 'permission-query', element: <PermissionQuery /> },
      { path: 'db-meta', element: <BackendDataManagement /> },
      { path: 'dao-hang', element: <JiuHaoHang /> },
      { path: 'purchase-demand/create', element: <PurchaseDemandCreate /> },
      { path: 'purchase-demand/:id', element: <PurchaseDemandDetail /> },
      { path: 'purchase-demand', element: <PurchaseDemandList /> },
      // 招采中心 > 采购申请 > 常规采购（create 在前避免被 :id 吞掉）
      { path: 'purchase-apply/regular/create', element: <RegularPurchaseCreate /> },
      { path: 'purchase-apply/regular', element: <RegularPurchaseList /> },
      { path: 'purchase-order/create', element: <PurchaseOrderCreate /> },
      { path: 'purchase-order/:id', element: <PurchaseOrderDetail /> },
      { path: 'purchase-min-order', element: <PurchaseMinOrder /> },
      { path: 'purchase-min-acceptance-period', element: <PurchaseMinAcceptancePeriod /> },
      { path: 'purchase-return-address', element: <PurchaseReturnAddress /> },
      { path: 'purchase-price', element: <PurchasePrice /> },
      { path: 'purchase-price/apply', element: <PurchasePriceApply /> },
      { path: 'sales-rebate-query', element: <SalesRebateQuery /> },
      { path: 'sales-rebate/apply', element: <SalesRebateApply /> },
      { path: 'purchase-contract', element: <PurchaseContract /> },
      { path: 'purchase-return', element: <PurchaseReturn /> },
      { path: 'purchase-return/review', element: <PurchaseReturnReview /> },
      { path: 'purchase-return/agent', element: <PurchaseReturnAgent /> },
      { path: 'purchase-return/bk', element: <PurchaseReturnBK /> },
      { path: 'qrcode-apply', element: <QrcodeApply /> },
      { path: 'statement-manage', element: <StatementManage /> },
      { path: 'statement-manage/bk', element: <StatementManageBK /> },
      { path: 'auto-reconcile-config', element: <AutoReconcileConfig /> },
      { path: 'non-auto-reconcile-config', element: <NonAutoReconcileConfig /> },
      { path: 'invoice-manage', element: <InvoiceManage /> },
      { path: 'invoice-manage/bk', element: <InvoiceManageBK /> },
      { path: 'advance-payment', element: <AdvancePayment /> },
      { path: 'shop-statement', element: <ShopStatement /> },
      { path: 'cost-deduction-config', element: <CostDeductionConfig /> },
      { path: 'cost-deduction-adjust', element: <CostDeductionAdjust /> },
      { path: 'security-check-query', element: <SecurityCheckQuery /> },
      { path: 'security-check-query/:id', element: <SecurityCheckDetail /> },
      { path: 'craftsman-skill', element: <SkillManagement /> },
      { path: 'courseware-manage', element: <CoursewareManage /> },
      { path: 'question-bank-manage', element: <QuestionBankList /> },
      { path: 'course-manage', element: <CourseManage /> },
      { path: 'training-task-manage', element: <TrainingTaskList /> },
      { path: 'quality-feedback-list', element: <QualityFeedbackList /> },
      { path: 'page-generator', element: <PageGenerator /> },
      { path: 'page-generator/create', element: <PageGeneratorEdit /> },
      { path: 'page-generator/edit/:id', element: <PageGeneratorEdit /> },
      { path: 'ai-model-config', element: <ModelManagement /> },
      { path: 'dynamic/:pageKey', element: <DynamicListPage /> },
      { path: 'dynamic/detail/:pageKey/:id', element: <DynamicDetailPage /> },
      { path: 'dynamic/form/:pageKey', element: <DynamicFormPage /> },
      { path: 'dynamic/form/:pageKey/:id', element: <DynamicFormPage /> },
      { path: 'approval/todo', element: <ApprovalTodo /> },
      { path: 'approval/mine', element: <ApprovalMine /> },
      { path: 'approval/my-apply', element: <MyApply /> },
      { path: 'approval/done', element: <ApprovalDone /> },
      { path: 'approval/cc', element: <ApprovalCc /> },
      { path: 'approval/start', element: <ApprovalStart /> },
      { path: 'approval/admin/process', element: <ApprovalProcessAdmin /> },
      { path: 'approval/admin/process/design/:id', element: <ProcessDesigner /> },
      // 查看态流程设计器：复用同一组件，/view/ 路径进入只读模式
      { path: 'approval/admin/process/view/:id', element: <ProcessDesigner /> },
      { path: 'approval/admin/business-binding', element: <BusinessBindingAdmin /> },
      { path: 'approval/admin/stats', element: <ApprovalStats /> },
      { path: 'approval/instance-detail/:instanceId', element: <ApprovalInstanceDetail /> },
      { path: 'message-center', element: <MessageCenter /> },
      { path: 'notify-template', element: <NotifyTemplateManagement /> },
      { path: '*', element: <BuildingView /> },
    ],
  },
]

export const router = createBrowserRouter(routes)
export default router
