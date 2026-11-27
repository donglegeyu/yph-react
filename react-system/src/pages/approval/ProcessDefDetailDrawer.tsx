import { Fragment, useEffect, useMemo, useState } from 'react'
import { theme } from 'antd'
import { CompanyTag, DrawerDetailTemplate, SectionTitle } from '@donglegeyu/company-ui'
import type { DrawerDetailField } from '@donglegeyu/company-ui'
import { FlowLink, FlowStep } from '@donglegeyu/company-ui'
import {
  fetchProcessDefinitionDiagram,
  fetchProcessDefinitionXml,
  fmtTime,
  type ProcessDefItem,
} from './api'

interface ProcessDefDetailDrawerProps {
  open: boolean
  record: ProcessDefItem | null
  onClose: () => void
}

/** 从 BPMN XML 提取审批节点名（userTask，文档顺序）。无 userTask 的导入流程返回空数组 */
function parseUserTasks(xml: string | null): string[] {
  if (!xml) return []
  const names: string[] = []
  const re = /<userTask[^>]*name="([^"]*)"/g
  let m: RegExpExecArray | null
  while ((m = re.exec(xml)) !== null) {
    if (m[1]) names.push(m[1])
  }
  return names
}

/** 流程定义详情抽屉（无设计草稿的历史流程兜底入口）：结构化头部 + 流程节点链；
 *  有设计草稿的流程由列表「详情」直接跳查看态设计器页面，不再走本抽屉 */
export function ProcessDefDetailDrawer({ open, record, onClose }: ProcessDefDetailDrawerProps) {
  const { token } = theme.useToken()
  const [loading, setLoading] = useState(true)
  const [diagramUrl, setDiagramUrl] = useState<string | null>(null)
  const [xml, setXml] = useState<string | null>(null)

  useEffect(() => {
    if (!open || !record) {
      return
    }
    let ignore = false
    let createdUrl: string | null = null
    setLoading(true)
    setDiagramUrl(null)
    setXml(null)

    let pending = 2
    const done = () => {
      pending -= 1
      if (pending === 0 && !ignore) setLoading(false)
    }

    // 流程图是 PNG 裸字节（非 ApiResult 包装），走 blob URL（仅作无 userTask 流程的兜底展示）
    fetchProcessDefinitionDiagram(record.id)
      .then((blob) => {
        if (!ignore && blob.size > 0) {
          createdUrl = URL.createObjectURL(blob)
          setDiagramUrl(createdUrl)
        }
      })
      .catch(() => {
        /* 无图形信息时静默，走兜底文案 */
      })
      .finally(done)

    // XML 仅用于解析节点链（原文不展示）；加载失败静默，节点链回退为 PNG 流程图
    fetchProcessDefinitionXml(record.id)
      .then((res) => {
        if (!ignore && res.code === 200 && res.data) setXml(res.data)
      })
      .catch(() => {
        /* 静默回退 */
      })
      .finally(done)

    return () => {
      ignore = true
      if (createdUrl) URL.revokeObjectURL(createdUrl)
    }
  }, [open, record])

  // 顶部关键字段行：对齐官方契约（label：value 纯文字行），流程名称/状态由内置 name/tags 呈现，不再重复；
  // 部署 ID 仅后端删除部署时内部使用（列表操作自动传 record.deploymentId），无需展示给用户
  const headerFields: DrawerDetailField[] = record
    ? [
        { label: '流程标识', value: record.key },
        { label: '版本', value: `v${record.version}` },
        { label: '发布时间', value: fmtTime(record.deployTime) },
      ]
    : []

  const flowTasks = useMemo(() => parseUserTasks(xml), [xml])
  const defSteps = useMemo(
    () => ['开始', ...flowTasks, '结束'].map((name) => ({ key: name, label: name })),
    [flowTasks],
  )
  const nodeWidth = defSteps.length > 8 ? 150 : 190

  return (
    <DrawerDetailTemplate
      title="流程定义详情"
      open={open}
      loading={loading}
      onClose={onClose}
      name={record ? record.name || record.key : undefined}
      tags={
        record ? (
          record.suspended ? (
            <CompanyTag color="warning">已停用</CompanyTag>
          ) : (
            <CompanyTag color="success">已启用</CompanyTag>
          )
        ) : undefined
      }
      fields={headerFields}
    >
      {record ? (
        <>
          <SectionTitle title="流程图" />
          {defSteps.length > 2 ? (
            <>
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 8,
                  alignItems: 'center',
                }}
              >
                {defSteps.map((step, i) => (
                  <Fragment key={step.key}>
                    {i > 0 && <FlowLink done={false} />}
                    {/* 定义详情为静态视图，节点统一中性灰 */}
                    <FlowStep label={step.label} status="pending" width={nodeWidth} />
                  </Fragment>
                ))}
              </div>
            </>
          ) : diagramUrl ? (
            <img src={diagramUrl} alt="流程图" style={{ maxWidth: '100%', maxHeight: 420 }} />
          ) : (
            <div style={{ color: token.colorTextTertiary, fontSize: 13 }}>流程图加载失败或流程文件缺少图形信息</div>
          )}
        </>
      ) : null}
    </DrawerDetailTemplate>
  )
}
