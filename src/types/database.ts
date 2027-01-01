export type Material = {
  id: string
  name: string
  unit: string
  reorder_level: number
  created_at: string
}

export type MaterialInsert = Omit<Material, 'id' | 'created_at'>

export type StockMovement = {
  id: string
  material_id: string
  movement_type: 'received' | 'used' | 'adjustment'
  quantity: number
  counted_quantity: number | null
  movement_date: string
  notes: string | null
  created_at: string
}

export type StockMovementInsert = Omit<StockMovement, 'id' | 'created_at' | 'counted_quantity'> & {
  counted_quantity?: number | null
}

export type DailyLog = {
  id: string
  work_date: string
  work_completed: string
  challenges: string | null
  created_at: string
}

export type DailyLogInsert = Omit<DailyLog, 'id' | 'created_at'>

export type LabourAttendance = {
  id: string
  attendance_date: string
  trade: string
  worker_count: number
  hours: number
  notes: string | null
  created_at: string
}

export type LabourAttendanceInsert = Omit<LabourAttendance, 'id' | 'created_at'>

export type ProjectUpdate = {
  id: string
  title: string
  content: string
  created_at: string
}

export type ProjectUpdateInsert = Omit<ProjectUpdate, 'id' | 'created_at'>

type TableDefinition<Row, Insert> = {
  Row: Row
  Insert: Insert
  Update: Partial<Insert>
  Relationships: []
}

export type Database = {
  public: {
    Tables: {
      materials: TableDefinition<Material, MaterialInsert>
      stock_movements: TableDefinition<StockMovement, StockMovementInsert>
      daily_logs: TableDefinition<DailyLog, DailyLogInsert>
      labour_attendance: TableDefinition<LabourAttendance, LabourAttendanceInsert>
      project_updates: TableDefinition<ProjectUpdate, ProjectUpdateInsert>
    }
    Views: Record<string, never>
    Functions: Record<string, never>
    Enums: Record<string, never>
    CompositeTypes: Record<string, never>
  }
}