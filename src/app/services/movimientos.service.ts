import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';

export interface MovimientoDetalle {
  Fecha: string;
  ClienteID: number;
  ClienteNombre: string;
  ProveedorNombre: string;
  TipoTransaccion: string;
  Cantidad: number;
  ProductoDWH: number;
  FacturaID: number;
}

export interface KPIs {
  totalRegistros: number;
  totalMovimientos: number;
  clientesActivos: number;
  proveedoresActivos: number;
}

export interface TopItem {
  nombre: string;
  total: number;
}

export interface TopCliente {
  clienteId: number;
  nombre: string;
  total: number;
}

export interface TipoTransaccion {
  tipo: string;
  total: number;
}

export interface TimelineData {
  fecha: string;
  total: number;
  anio?: number;
  mes?: number;
}

export interface SummaryResponse {
  success: boolean;
  kpis: KPIs;
  topProveedores: TopItem[];
  topClientes: TopCliente[];
  tiposTransaccion: TipoTransaccion[];
}

export interface MovimientosResponse {
  success: boolean;
  data: MovimientoDetalle[];
  pagination: {
    total: number;
    limit: number;
    offset: number;
    hasMore: boolean;
  };
}

export interface TimelineResponse {
  success: boolean;
  data: TimelineData[];
  granularity: string;
}

export interface OptionsResponse {
  success: boolean;
  data: Array<{value: string | number, label: string}>;
}

export interface FiltroParams {
  fechaDesde?: string | null;
  fechaHasta?: string | null;
  cliente?: string | null;
  proveedor?: string | null;
  tipo?: string | null;
  limit?: number;
  offset?: number;
  granularity?: 'day' | 'week' | 'month' | 'year'; // <-- agregamos 'year'
}
@Injectable({ providedIn: 'root' })
export class MovimientosService {
  private baseUrl = 'https://wwi-backend.onrender.com/api';

  constructor(private http: HttpClient) {}

  /**
   * Health check del servidor
   */
  checkHealth(): Observable<any> {
    return this.http.get(`${this.baseUrl}/health`).pipe(
      catchError(err => {
        console.error('Health check failed:', err);
        return of({ status: 'error', error: 'Servidor no disponible' });
      })
    );
  }

  /**
   * Obtener resumen y KPIs
   */
  getSummary(filtros: FiltroParams = {}): Observable<SummaryResponse> {
    const params = this.buildHttpParams(filtros);

    return this.http.get<SummaryResponse>(`${this.baseUrl}/summary`, { params }).pipe(
      map(response => {
        // Asegurar que los números sean válidos
        if (response.success && response.kpis) {
          response.kpis.totalMovimientos = Math.abs(response.kpis.totalMovimientos || 0);
          response.kpis.totalRegistros = Math.abs(response.kpis.totalRegistros || 0);
          response.kpis.clientesActivos = Math.abs(response.kpis.clientesActivos || 0);
          response.kpis.proveedoresActivos = Math.abs(response.kpis.proveedoresActivos || 0);
        }
        return response;
      }),
      catchError(err => {
        console.error('Error getting summary:', err);
        return of({
          success: false,
          kpis: { totalRegistros: 0, totalMovimientos: 0, clientesActivos: 0, proveedoresActivos: 0 },
          topProveedores: [],
          topClientes: [],
          tiposTransaccion: []
        } as SummaryResponse);
      })
    );
  }

  /**
   * Obtener movimientos detallados
   */
  getMovimientos(filtros: FiltroParams = {}): Observable<MovimientosResponse> {
    const params = this.buildHttpParams(filtros);

    return this.http.get<MovimientosResponse>(`${this.baseUrl}/movimientos`, { params }).pipe(
      catchError(err => {
        console.error('Error getting movimientos:', err);
        return of({
          success: false,
          data: [],
          pagination: { total: 0, limit: 1000, offset: 0, hasMore: false }
        } as MovimientosResponse);
      })
    );
  }

  /**
   * Obtener evolución temporal
   */
  getTimeline(filtros: FiltroParams = {}): Observable<TimelineResponse> {
    const params = this.buildHttpParams(filtros);

    return this.http.get<TimelineResponse>(`${this.baseUrl}/timeline`, { params }).pipe(
      catchError(err => {
        console.error('Error getting timeline:', err);
        return of({
          success: false,
          data: [],
          granularity: filtros.granularity || 'day'
        } as TimelineResponse);
      })
    );
  }

  /**
   * Obtener opciones para filtros
   */
  getOptions(tipo: 'proveedores' | 'tipos' | 'clientes'): Observable<OptionsResponse> {
    return this.http.get<OptionsResponse>(`${this.baseUrl}/options/${tipo}`).pipe(
      catchError(err => {
        console.error(`Error getting options for ${tipo}:`, err);
        return of({ success: false, data: [] } as OptionsResponse);
      })
    );
  }

  /**
   * Helper para construir HttpParams
   */
  private buildHttpParams(filtros: FiltroParams): HttpParams {
    let params = new HttpParams();

    Object.keys(filtros).forEach(key => {
      const value = (filtros as any)[key];
      if (value !== null && value !== undefined && value !== '') {
        params = params.set(key, value.toString());
      }
    });

    return params;
  }
}
