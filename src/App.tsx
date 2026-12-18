import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { HomePage } from '@/pages/HomePage'
import { CatalogPage } from '@/pages/CatalogPage'
import { DetailPage } from '@/pages/DetailPage'
import { PracticePage } from '@/pages/PracticePage'
import { ResultPage } from '@/pages/ResultPage'
import { ReviewPage } from '@/pages/ReviewPage'
import { RecallPage } from '@/pages/RecallPage'
import { RoflPage } from '@/pages/RoflPage'
import { NapisaniePage } from '@/pages/NapisaniePage'
import { MeowthNav } from '@/components/MeowthNav'

const routerBasename = (import.meta.env.BASE_URL || '/').replace(/\/$/, '') || '/'

export default function App() {
  return (
    <BrowserRouter basename={routerBasename}>
      <MeowthNav />
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/catalog/:level" element={<CatalogPage />} />
        <Route path="/kanji/:id" element={<DetailPage />} />
        <Route path="/practice/:id" element={<PracticePage />} />
        <Route path="/result/:id" element={<ResultPage />} />
        <Route path="/review" element={<ReviewPage />} />
        <Route path="/recall" element={<RecallPage />} />
        <Route path="/napisanie" element={<NapisaniePage />} />
        <Route path="/rofl" element={<RoflPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
