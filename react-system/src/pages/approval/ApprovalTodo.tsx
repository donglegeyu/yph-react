import { useCallback, useEffect, useState } from 'react'
import { theme } from 'antd'
import { useNavigate } from 'react-router-dom'
import {
  ActionCell,
  CompanyMessage,
  EllipsisText,
  StatisticsListPage,
  type PageResponse,
  type StatisticCardConfig,
  type StatisticsColumn,
} from '@donglegeyu/company-ui'
import { fetchMyCards, fetchTodo, fmtTime, type MyCards, type TaskItem } from './api'
import { API_ENDPOINTS } from '@/constants/api'

/** 顶部搜索框对应字段：按任务名称/标题模糊匹配 */
const SEARCH_KEY = 'keyword'

/** 高级筛选抽屉字段：与列表字段一一对应（时间区间用 起/止 两个 date 字段实现） */
const filterFields = [
  { key: 'businessName', label: '业务类型', type: 'input' as const },
  { key: 'title', label: '申请标题', type: 'input' as const },
  { key: 'taskName', label: '当前节点', type: 'input' as const },
  { key: 'applicantName', label: '申请人', type: 'input' as const },
  { key: 'createTimeFrom', label: '到达时间起', type: 'date' as const },
  { key: 'createTimeTo', label: '到达时间止', type: 'date' as const },
]

interface TaskRecord extends TaskItem, Record<string, unknown> {}

/** 统计卡片兜底值：接口未返回/失败时按 0 渲染，与列表失败时空态展示的容错语义保持一致 */
const DEFAULT_CARDS: MyCards = {
  myTodoCount: 0,
  approachingOverdueCount: 0,
  overdueCount: 0,
  submitFailCount: 0,
}

export function ApprovalTodo() {
  const { token } = theme.useToken()
  const navigate = useNavigate()

  /** 表格列配置：render 内使用主题 token，故定义在组件内部 */
  const columns: StatisticsColumn<TaskRecord>[] = [
    {
      key: 'title',
      label: '申请标题',
      // 全表唯一弹性列会被定宽列挤成竖排单字，显式定宽让各列按比例分配空间
      width: 220,
      render: (_, record) => {
        if (record.title) return <EllipsisText>{record.title}</EllipsisText>
        return (
          <EllipsisText style={{ color: token.colorTextQuaternary }}>
            未关联业务单据（{record.processInstanceId.slice(0, 8)}）
          </EllipsisText>
        )
      },
    },
    {
      key: 'businessName',
      label: '业务类型',
      width: 120,
      render: (_, record) => <>{record.businessName || '-'}</>,
    },
    {
      key: 'taskName',
      label: '当前节点',
      width: 140,
      render: (_, record) => <>{record.taskName || '-'}</>,
    },
    {
      key: 'prevTaskName',
      label: '上节点名称',
      width: 140,
      render: (_, record) => <>{record.prevTaskName || '-'}</>,
    },
    {
      key: 'prevOperatorName',
      label: '上节点处理人',
      width: 120,
      render: (_, record) => <>{record.prevOperatorName || '-'}</>,
    },
    {
      key: 'applicantName',
      label: '申请人',
      width: 120,
      render: (_, record) => <>{record.applicantName || '-'}</>,
    },
    {
      key: 'applicantDeptName',
      label: '部门',
      width: 120,
      render: (_, record) => <>{record.applicantDeptName || '-'}</>,
    },
    {
      key: 'createTime',
      label: '到达时间',
      width: 180,
      render: (_, record) => <>{fmtTime(record.createTime)}</>,
    },
    {
      key: 'startTime',
      label: '发起时间',
      width: 180,
      render: (_, record) => <>{fmtTime(record.startTime)}</>,
    },
  ]

  /** 统计卡片数据：接口失败保持兜底值（卡片区始终渲染） */
  const [cards, setCards] = useState<MyCards>(DEFAULT_CARDS)

  useEffect(() => {
    let cancelled = false
    fetchMyCards()
      .then((res) => {
        if (!cancelled && res.code === 200 && res.data) {
          setCards(res.data)
        }
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [])

  const statisticCards: StatisticCardConfig[] = [
    { key: 'myTodo', title: '我的待办', value: cards.myTodoCount },
    { key: 'approachingOverdue', title: '即将超时', value: cards.approachingOverdueCount },
    { key: 'overdue', title: '超时预警', value: cards.overdueCount },
    { key: 'submitFail', title: '提交失败', value: cards.submitFailCount },
  ]

  const fetchData = useCallback(
    async (params: Record<string, unknown>): Promise<PageResponse<TaskRecord>> => {
      const str = (key: string) => String(params[key] ?? '').trim()
      const res = await fetchTodo({
        pageNum: Number(params.pageNum ?? 1),
        pageSize: Number(params.pageSize ?? 10),
        keyword: str('keyword') || undefined,
        applicantName: str('applicantName') || undefined,
        businessName: str('businessName') || undefined,
        title: str('title') || undefined,
        taskName: str('taskName') || undefined,
        createTimeFrom: str('createTimeFrom') || undefined,
        createTimeTo: str('createTimeTo') || undefined,
      })
      if (res.code !== 200 || !res.data) {
        CompanyMessage.error(res.message || '待办任务加载失败')
        return { list: [], total: 0, pageNum: 1, pageSize: 10 }
      }
      return {
        // 后端为 PageResponse 契约（list/pageNum/pageSize），在此处统一转成 PageResponse
        list: res.data.list as unknown as TaskRecord[],
        total: res.data.total,
        pageNum: res.data.pageNum,
        pageSize: res.data.pageSize,
      }
    },
    [],
  )

  return (
    <StatisticsListPage<TaskRecord>
      title="待办任务"
      statisticCards={statisticCards}
      searchPlaceholder="搜索任务名称"
      searchKey={SEARCH_KEY}
      filterFields={filterFields}
      columns={columns}
      rowKey="taskId"
      defaultPageSize={10}
      fetchData={fetchData}
      viewEndpoint={API_ENDPOINTS.APPROVAL_VIEWS}
      emptyText="暂无待办任务"
      actionColumn={{
        width: 100,
        title: '操作',
        render: (record) => (
          <ActionCell
            buttons={[
              {
                key: 'view',
                label: '去审批',
                onClick: () =>
                  navigate(`/approval/instance-detail/${record.processInstanceId}?from=todo&taskId=${record.taskId}`),
              },
            ]}
          />
        ),
      }}
    />
  )
}
