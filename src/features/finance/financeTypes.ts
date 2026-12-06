export interface Department {
  id: string
  name: string
}

export interface Budget {
  period: string
  departmentId: string
  amount: number
}

export interface Expense {
  id: string
  postingDate: string
  departmentId: string
  account: string
  description: string
  amount: number
}

export interface FinanceData {
  currency: 'KRW'
  periods: string[]
  departments: Department[]
  budgets: Budget[]
  expenses: Expense[]
}
