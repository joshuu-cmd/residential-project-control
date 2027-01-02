import { supabase } from '../config/supabase'
import type {
  DailyLog,
  LabourAttendance,
  Material,
  ProjectUpdate,
  StockMovement,
} from '../types/database'

export type ProjectData = {
  materials: Material[]
  movements: StockMovement[]
  dailyLogs: DailyLog[]
  labour: LabourAttendance[]
  updates: ProjectUpdate[]
}

export async function fetchProjectData(): Promise<ProjectData> {
  const [materials, movements, dailyLogs, labour, updates] = await Promise.all([
    supabase.from('materials').select('*').order('name'),
    supabase.from('stock_movements').select('*')
      .order('movement_date', { ascending: false })
      .order('created_at', { ascending: false }),
    supabase.from('daily_logs').select('*').order('work_date', { ascending: false }),
    supabase.from('labour_attendance').select('*').order('attendance_date', { ascending: false }),
    supabase.from('project_updates').select('*').order('created_at', { ascending: false }),
  ])

  if (materials.error) throw new Error(`Could not load materials: ${materials.error.message}`)
  if (movements.error) throw new Error(`Could not load stock movements: ${movements.error.message}`)
  if (dailyLogs.error) throw new Error(`Could not load daily work logs: ${dailyLogs.error.message}`)
  if (labour.error) throw new Error(`Could not load labour attendance: ${labour.error.message}`)
  if (updates.error) throw new Error(`Could not load project updates: ${updates.error.message}`)

  return {
    materials: materials.data ?? [],
    movements: movements.data ?? [],
    dailyLogs: dailyLogs.data ?? [],
    labour: labour.data ?? [],
    updates: updates.data ?? [],
  }
}

export function getStockOnHand(materialId: string, movements: StockMovement[]): number {
  return movements.reduce((total, movement) => {
    if (movement.material_id !== materialId) return total
    if (movement.movement_type === 'received') return total + movement.quantity
    if (movement.movement_type === 'used') return total - movement.quantity
    return total + movement.quantity
  }, 0)
}

export function formatMovementType(movement: StockMovement): string {
  if (movement.movement_type === 'received') return 'Received'
  if (movement.movement_type === 'used') return 'Used'
  return 'Stock count adjustment'
}

export function formatMovementQuantityChange(movement: StockMovement): string {
  if (movement.movement_type === 'used') return `-${movement.quantity.toLocaleString()}`
  if (movement.quantity > 0) return `+${movement.quantity.toLocaleString()}`
  return movement.quantity.toLocaleString()
}

export function formatDate(date: string): string {
  return new Date(`${date}T00:00:00`).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}
