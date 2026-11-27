/* eslint-disable @typescript-eslint/no-explicit-any */
import { useState, useCallback } from 'react'

/** 状态色：组件库（antd 主题）预设语义色，颜色跟随组件库 token，项目唯一状态色彩源 */
export type StatusTagColor = 'success' | 'processing' | 'error' | 'warning' | 'default'

export interface StatusConfig {
  text: string
  color: StatusTagColor
  [key: string]: any
}

export interface UseStatusMapOptions {
  defaultStatusMap?: Record<string, StatusConfig>
}

export function useStatusMap(options: UseStatusMapOptions = {}) {
  const [statusMap, setStatusMap] = useState<Record<string, StatusConfig>>(
    options.defaultStatusMap || {}
  )

  const registerStatusMap = useCallback((map: Record<string, StatusConfig>) => {
    setStatusMap(map)
  }, [])

  const addStatus = useCallback((key: string, config: StatusConfig) => {
    setStatusMap((prev) => ({ ...prev, [key]: config }))
  }, [])

  const getStatusText = useCallback(
    (status: string): string => {
      if (!status) return ''
      return statusMap[status]?.text || status
    },
    [statusMap]
  )

  const getStatusColor = useCallback(
    (status: string): StatusTagColor => {
      return statusMap[status]?.color || 'default'
    },
    [statusMap]
  )

  const getStatusConfig = useCallback(
    (status: string): StatusConfig | undefined => {
      return statusMap[status]
    },
    [statusMap]
  )

  const hasStatus = useCallback(
    (status: string): boolean => {
      return status in statusMap
    },
    [statusMap]
  )

  const getAllStatuses = useCallback((): Array<{ key: string; config: StatusConfig }> => {
    return Object.entries(statusMap).map(([key, config]) => ({ key, config }))
  }, [statusMap])

  const clearStatusMap = useCallback(() => {
    setStatusMap({})
  }, [])

  return {
    statusMap,
    registerStatusMap,
    addStatus,
    getStatusText,
    getStatusColor,
    getStatusConfig,
    hasStatus,
    getAllStatuses,
    clearStatusMap,
  }
}
