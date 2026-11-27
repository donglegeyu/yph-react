import { useState } from 'react'
import { useParams, useNavigate, useLocation } from 'react-router-dom'
import { CompanyButton } from '@donglegeyu/company-ui'
import { useSmartBack } from '@/hooks/useSmartBack'
import { CraftsmanApplicationDetailView, type CraftsmanApplicationInfo } from './CraftsmanApplicationDetailView'
import './CraftsmanApplicationDetail.scss'

/** 工匠申请业务详情页：页面壳（返回 + 编辑入口），内容渲染复用 CraftsmanApplicationDetailView */
export default function CraftsmanApplicationDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const handleSmartBack = useSmartBack()
  const [detail, setDetail] = useState<CraftsmanApplicationInfo | null>(null)

  const canEdit = detail?.status === 'draft' || detail?.status === 'rejected'

  return (
    <div className="craftsman-application-detail-page" style={{ position: 'relative', flex: 1, minHeight: 0, width: '100%' }}>
      <CraftsmanApplicationDetailView
        id={id ?? ''}
        showBack
        onBack={handleSmartBack}
        onDetailLoaded={setDetail}
        titleActions={
          canEdit && detail ? (
            <CompanyButton
              type="primary"
              onClick={() => navigate(`/craftsman-application/${detail.id}/edit`, { state: { from: location.pathname, mode: 'application' } })}
            >
              编辑
            </CompanyButton>
          ) : null
        }
      />
    </div>
  )
}
