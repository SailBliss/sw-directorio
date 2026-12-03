import { Route, Routes } from 'react-router-dom';

export function App() {
  return <Routes><Route path="*" element={<main><h1>DirectorioSW</h1></main>} /></Routes>;
}
