import { BrowserRouter } from 'react-router-dom'
import AppRouter from './app/router.jsx'
import AuthBootstrap from './components/routing/AuthBootstrap.jsx'

const App = () => {
  return (
    <BrowserRouter>
      <AuthBootstrap>
        <AppRouter />
      </AuthBootstrap>
    </BrowserRouter>
  )
}

export default App
