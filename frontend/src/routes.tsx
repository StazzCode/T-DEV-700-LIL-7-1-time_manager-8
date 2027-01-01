import type { RouteObject } from 'react-router-dom'
import { RequireAuth, RequireRole } from './auth/guards'
import { Layout } from './components/Layout'
import { AccountPage } from './pages/AccountPage'
import { DashboardPage } from './pages/DashboardPage'
import { ForbiddenPage } from './pages/ForbiddenPage'
import { HistoryPage } from './pages/HistoryPage'
import { LoginPage } from './pages/LoginPage'
import { MyCorrectionsPage } from './pages/MyCorrectionsPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { UsersPage } from './pages/UsersPage'

export const routes: RouteObject[] = [
  {
    element: <Layout />,
    children: [
      { path: '/login', element: <LoginPage /> },
      {
        element: <RequireAuth />,
        children: [
          { path: '/', element: <DashboardPage /> },
          { path: '/history', element: <HistoryPage /> },
          { path: '/corrections', element: <MyCorrectionsPage /> },
          { path: '/account', element: <AccountPage /> },
          {
            element: <RequireRole allow="manager" />,
            children: [{ path: '/users', element: <UsersPage /> }],
          },
        ],
      },
      { path: '/403', element: <ForbiddenPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]
