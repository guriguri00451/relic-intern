import { BrowserRouter, Route, Routes } from 'react-router'

function Placeholder() {
  return (
    <main className="mx-auto max-w-md p-6">
      <p className="score-number-accent">00.000</p>
    </main>
  )
}

// TODO(T-006): 認証・全ルート・レイアウトを作り込む
export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="*" element={<Placeholder />} />
      </Routes>
    </BrowserRouter>
  )
}
