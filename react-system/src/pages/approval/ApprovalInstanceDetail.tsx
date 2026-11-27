import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { theme } from 'antd'
import {
  ApprovalActionBar,
  CompanyButton,
  CompanyEmpty,
  CompanyMessage,
  CompanySpin,
  PageTitle,
  SectionTitle,
} from '@donglegeyu/company-ui'
import type {
  ApprovalActionPayload,
  ApprovalAddSignPayload,
  ApprovalRejectPayload,
  ApprovalTransferPayload,
} from '@donglegeyu/company-ui'
import {
  addSignTask,
  approveTask,
  fetchInstanceDetail,
  fetchTaskDetail,
  rejectTask,
  toUserOptions,
  transferTask,
  urgeInstance,
  withdrawInstance,
  type TaskDetail,
} from './api'
import { useSysUsers } from './useSysUsers'
import { buildFlowData, normalizeInstance, type NormalizedDetail } from './flow-data'
import { GenericFormRenderer, parseFormData } from './business-renderers/GenericFormRenderer'
import { CraftsmanApplicationDetailView } from '@/pages/common/CraftsmanApplicationDetailView'

/** 详情页来源：决定底部操作栏形态 */
type ApprovalFrom = 'todo' | 'done' | 'mine' | 'cc'

function normalizeTask(detail: TaskDetail): NormalizedDetail {
  return {
    taskId: detail.taskId,
    status: detail.status || 'running',
    title: detail.title || '',
    processName: detail.processName || '',
    businessNo: detail.businessNo || '',
    applicantName: detail.applicantName || '',
    currentNode: detail.taskName || '',
    startTime: detail.createTime,
    endTime: null,
    formData: detail.formData,
    timeline: detail.timeline || [],
    businessType: detail.businessType ?? null,
    businessId: detail.businessId ?? null,
    rejectTargets: detail.rejectTargets ?? [],
    nodeChain: detail.nodeChain ?? [],
    ccUsers: detail.ccUsers ?? [],
    currentNodes: detail.currentNodes ?? [],
  }
}

const ACTION_DONE_MESSAGE = {
  agree: '已同意',
  reject: '已驳回',
  transfer: '已转办',
  addSign: '已加签',
} as const

export function ApprovalInstanceDetail() {
  const { token } = theme.useToken()
  const navigate = useNavigate()
  const { instanceId } = useParams<{ instanceId: string }>()
  const [searchParams] = useSearchParams()
  const from = (searchParams.get('from') || '') as ApprovalFrom
  const taskId = searchParams.get('taskId')

  const [loading, setLoading] = useState(true)
  const [detail, setDetail] = useState<NormalizedDetail | null>(null)
  const [withdrawing, setWithdrawing] = useState(false)
  const { users, loading: usersLoading } = useSysUsers()

  useEffect(() => {
    if (!instanceId) return
    let ignore = false
    setLoading(true)
    const request =
      from === 'todo' && taskId
        ? fetchTaskDetail(taskId)
        : fetchInstanceDetail(instanceId)
    request
      .then((res) => {
        if (ignore) return
        if (res.code === 200 && res.data) {
          setDetail(
            from === 'todo' && taskId
              ? normalizeTask(res.data as TaskDetail)
              : normalizeInstance(res.data)
          )
        } else {
          CompanyMessage.error(res.message || '审批详情加载失败')
        }
      })
      .catch(() => {
        if (!ignore) CompanyMessage.error('审批详情加载失败')
      })
      .finally(() => {
        if (!ignore) setLoading(false)
      })
    return () => {
      ignore = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [instanceId, taskId])

  const formDataObj = useMemo(() => parseFormData(detail?.formData), [detail?.formData])

  /** 驳回后可改重提：仅工匠申请注册了编辑入口（其余业务类型 Phase 3 补充） */
  const canReSubmit =
    from === 'mine' && detail?.status === 'rejected' && detail.businessType === 'craftsman_application' && detail.businessId != null

  const goBack = () => navigate(-1)

  /** 审批动作完成后返回列表（列表路由重新挂载自动刷新） */
  const finishWithMessage = (message: string) => {
    CompanyMessage.success(message)
    navigate(-1)
  }

  /** 驳回可退回节点：固定「退回发起人」+ 该实例已走过的审批节点（附最近处理人） */
  const rejectNodeOptions = useMemo(() => {
    const walked = (detail?.rejectTargets ?? []).map((target) => ({
      label: `${target.nodeName || target.nodeKey}${target.operators ? `（${target.operators}）` : ''}`,
      value: target.nodeKey,
    }))
    return [{ label: '退回发起人（可修改后重新提交）', value: '__start__' }, ...walked]
  }, [detail])

  /** 操作抽屉统一提交：组件已做必选校验（退回节点/目标处理人），此处按类型分发请求 */
  const handleAction = async (payload: ApprovalActionPayload) => {
    if (!detail?.taskId) return
    const ccUserNames = payload.ccUsers.map((option) => {
      const user = users.find((item) => item.id === option.id)
      return user?.realName || user?.nickname || user?.username || ''
    })
    let res
    if (payload.type === 'agree') {
      res = await approveTask(detail.taskId, payload.comment, payload.ccUsers.map((option) => option.id), ccUserNames)
    } else if (payload.type === 'reject') {
      // 组件契约：onReject 注入 ApprovalRejectPayload（含 mode/nodeKey）
      const { mode, nodeKey } = payload as ApprovalRejectPayload
      res = await rejectTask(
        detail.taskId,
        payload.comment,
        mode === 'node' ? nodeKey : undefined,
        payload.ccUsers.map((option) => option.id),
        ccUserNames,
      )
    } else {
      // 组件契约：onTransfer/onAddSign 注入对应 Payload（含 targetId）
      const pickedId = Number((payload as ApprovalTransferPayload | ApprovalAddSignPayload).targetId)
      const target = users.find((user) => user.id === pickedId)
      const targetName = target?.realName || target?.nickname || target?.username || ''
      res =
        payload.type === 'transfer'
          ? await transferTask(detail.taskId, pickedId, targetName, payload.comment)
          : await addSignTask(detail.taskId, pickedId, targetName, payload.comment)
    }
    if (res.code !== 200) {
      // 失败抛错：抽屉保持打开（组件约定）
      throw new Error(res.message || '操作失败')
    }
    const rejectPayload = payload as ApprovalRejectPayload
    if (payload.type === 'reject' && rejectPayload.mode === 'node') {
      finishWithMessage(rejectPayload.nodeKey === '__start__' ? '已退回发起人' : '已退回指定节点')
    } else {
      finishWithMessage(ACTION_DONE_MESSAGE[payload.type])
    }
  }

  const handleWithdraw = async () => {
    if (!instanceId) return
    setWithdrawing(true)
    try {
      const res = await withdrawInstance(instanceId)
      if (res.code === 200) {
        finishWithMessage('已撤回')
      } else {
        CompanyMessage.error(res.message || '撤回失败')
      }
    } catch {
      CompanyMessage.error('撤回失败')
    } finally {
      setWithdrawing(false)
    }
  }

  const handleUrge = async () => {
    if (!instanceId) return
    try {
      const res = await urgeInstance(instanceId)
      if (res.code === 200) {
        CompanyMessage.success('已提醒审批人尽快处理')
      } else {
        CompanyMessage.error(res.message || '催办失败')
      }
    } catch {
      CompanyMessage.error('催办失败')
    }
  }

  /** 查看流程抽屉数据：流程图节点链 + 处理记录 + 抄送人（数据驱动，展示逻辑全部在组件内） */
  const flowData = useMemo(
    () => (detail ? buildFlowData(detail, users) : undefined),
    [detail, users]
  )

  if (loading && !detail) {
    return (
      <div style={{ minHeight: 400, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <CompanySpin />
      </div>
    )
  }

  if (!detail) {
    return (
      <div style={{ padding: 24 }}>
        <CompanyEmpty description="审批详情不存在或已被删除">
          <CompanyButton type="primary" onClick={goBack}>
            返回列表
          </CompanyButton>
        </CompanyEmpty>
      </div>
    )
  }

  /** 工匠申请：整个业务详情页原样嵌入（DetailPageTemplate，水平留白 12px），页脚需与卡片对齐 */
  const isCraftsmanEmbedded = detail.businessType === 'craftsman_application' && detail.businessId != null

  /** 待办操作：转办/加签/驳回/同意（仅待办有 taskId 可操作；查看流程独立于来源，见 viewFlowActions） */
  const todoActions = detail.taskId
    ? (['transfer', 'addSign', 'reject', 'agree'] as const)
    : []
  /** 我的申请操作：催办 + 撤回（进行中） */
  const mineActions = from === 'mine' && detail.status === 'running'
    ? [
        { key: 'urge', label: '催办', onClick: () => void handleUrge() },
        { key: 'withdraw', label: '撤回', danger: true, loading: withdrawing, onClick: () => void handleWithdraw() },
      ]
    : []
  /** 查看流程：所有来源（待办/已办/我发起的/抄送）均可查看 */
  const viewFlowActions = flowData ? [{ key: 'flow', type: 'viewFlow' as const }] : []

  /** 按钮位置：待办 → 底部 sticky 栏；我发起的/抄送我的/已办 → 页面标题最右侧 */
  const isTodo = from === 'todo'

  /** 标题右侧操作区（非待办来源）：审批操作栏在前、修改重提（主按钮）最后贴右缘 */
  const titleActions = !isTodo && detail ? (
    <>
      {(mineActions.length > 0 || viewFlowActions.length > 0 || todoActions.length > 0) && (
        <ApprovalActionBar
          actions={[...mineActions, ...viewFlowActions, ...todoActions]}
          users={toUserOptions(users)}
          usersLoading={usersLoading}
          rejectNodeOptions={rejectNodeOptions}
          currentNodeName={detail.currentNode}
          flow={flowData}
          onAgree={handleAction}
          onReject={handleAction}
          onTransfer={handleAction}
          onAddSign={handleAction}
        />
      )}
      {canReSubmit && detail.businessId != null && (
        <CompanyButton
          type="primary"
          style={{ marginLeft: 8 }}
          onClick={() => navigate(`/craftsman-application/${detail.businessId}/edit`, { state: { from: '/approval/mine', mode: 'application' } })}
        >
          修改重提
        </CompanyButton>
      )}
    </>
  ) : null

  return (
    <div style={{ minHeight: '100%', display: 'flex', flexDirection: 'column' }}>
      {/* 工匠申请：整个业务详情页原样嵌入（含样式），仅页面标题换成审批标题 */}
      {isCraftsmanEmbedded ? (
        <div
          className="craftsman-application-detail-page"
          style={{ position: 'relative', flex: 1, width: '100%' }}
        >
          <CraftsmanApplicationDetailView
            id={String(detail.businessId)}
            title={detail.title || detail.businessNo || '审批详情'}
            showBack
            onBack={goBack}
            titleActions={titleActions}
          />
        </div>
      ) : (
        /* 其余业务类型暂无独立详情页：保留标题栏 + 表单快照描述列表 */
        <div style={{ padding: '0 24px', background: token.colorBgLayout, flex: 1 }}>
          <div style={{ paddingTop: 16 }}>
            <PageTitle
              title={detail.title || detail.businessNo || '审批详情'}
              showBack
              showBackText
              onBack={goBack}
              actions={titleActions}
            />
          </div>
          <div style={{ paddingBottom: 24 }}>
            <SectionTitle title="业务详情" />
            {detail.formData ? (
              <GenericFormRenderer formData={formDataObj} />
            ) : (
              <CompanyEmpty image={CompanyEmpty.PRESENTED_IMAGE_SIMPLE} description="无表单内容" />
            )}
          </div>
        </div>
      )}

      {/* 待办来源：底部 sticky 操作栏 */}
      {isTodo && (
        <div
          style={{
            position: 'sticky',
            bottom: 0,
            zIndex: 10,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'flex-end',
            // 工匠嵌入分支：左右 margin 12px 收窄页脚、与 DetailPageTemplate 白卡对齐（padding 0 0.75rem）；
            // 兜底分支：无 margin，内容区水平留白 24px，保持原样
            padding: isCraftsmanEmbedded ? '12px' : '12px 24px',
            margin: isCraftsmanEmbedded ? '0 12px' : undefined,
            background: token.colorBgContainer,
            borderTop: `1px solid ${token.colorBorderSecondary}`,
          }}
        >
          {/* 审批操作栏（公司业务组件）：按钮集合可配置，点击打开对应抽屉 */}
          {(mineActions.length > 0 || viewFlowActions.length > 0 || todoActions.length > 0) && (
            <ApprovalActionBar
              actions={[...mineActions, ...viewFlowActions, ...todoActions]}
              users={toUserOptions(users)}
              usersLoading={usersLoading}
              rejectNodeOptions={rejectNodeOptions}
              currentNodeName={detail.currentNode}
              flow={flowData}
              onAgree={handleAction}
              onReject={handleAction}
              onTransfer={handleAction}
              onAddSign={handleAction}
            />
          )}
        </div>
      )}
    </div>
  )
}

