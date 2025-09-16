import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ChartConfiguration, ChartData, ChartType } from 'chart.js';
import { NgChartsModule } from 'ng2-charts';
import { Subject } from 'rxjs';
import { debounceTime, distinctUntilChanged, takeUntil } from 'rxjs/operators';
import {
  MovimientosService,
  FiltroParams,
  KPIs,
  TopItem,
  TopCliente,
  TipoTransaccion
} from '../../services/movimientos.service';



@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule, NgChartsModule],
  templateUrl: './dashboard.component.html',
  styleUrls: ['./dashboard.component.css']
})
export class DashboardComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();
  private filterChange$ = new Subject<void>();

  // Estado de carga
  loading = false;
  error: string | null = null;

  // Filtros
  filtros: FiltroParams = {
    fechaDesde: null,
    fechaHasta: null,
    cliente: null,
    proveedor: null,
    tipo: null
  };

  // Opciones para selects
  proveedoresOptions: Array<{ value: string, label: string }> = [];
  tiposOptions: Array<{ value: string, label: string }> = [];
  clientesOptions: Array<{ value: string, label: string }> = [];

  // KPIs
  kpis: KPIs = {
    totalRegistros: 0,
    totalMovimientos: 0,
    clientesActivos: 0,
    proveedoresActivos: 0
  };

  // Datos para gráficos
  topProveedores: TopItem[] = [];
  topClientes: TopCliente[] = [];
  tiposTransaccion: TipoTransaccion[] = [];

  // Configuración de gráficos
  lineChartData: ChartConfiguration<'line'>['data'] = {
    labels: [],
    datasets: []
  };

  donutChartData: ChartConfiguration<'doughnut'>['data'] = {
    labels: [],
    datasets: []
  };

  proveedoresChartData: ChartConfiguration<'bar'>['data'] = {
    labels: [],
    datasets: []
  };

  clientesChartData: ChartConfiguration<'bar'>['data'] = {
    labels: [],
    datasets: []
  };

  // Opciones de gráficos
  lineChartOptions: ChartConfiguration<'line'>['options'] = {
    responsive: true,
    maintainAspectRatio: false,
    scales: {
      x: {
        display: true,
        title: {
          display: true,
          text: 'Fecha'
        }
      },
      y: {
        display: true,
        beginAtZero: true,
        title: {
          display: true,
          text: 'Cantidad'
        }
      }
    },
    plugins: {
      legend: {
        display: true,
        position: 'top'
      },
      tooltip: {
        mode: 'index',
        intersect: false
      }
    }
  };

  barChartOptions: ChartConfiguration<'bar'>['options'] = {
    responsive: true,
    maintainAspectRatio: false,
    indexAxis: 'y' as const,
    scales: {
      x: {
        beginAtZero: true,
        title: {
          display: true,
          text: 'Cantidad'
        }
      },
      y: {
        title: {
          display: true,
          text: 'Elemento'
        }
      }
    },
    plugins: {
      legend: {
        display: false
      },
      tooltip: {
        callbacks: {
          label: (context) => {
            return `${context.parsed.x.toLocaleString()} movimientos`;
          }
        }
      }
    }
  };

  donutChartOptions: ChartConfiguration<'doughnut'>['options'] = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: 'bottom'
      },
      tooltip: {
        callbacks: {
          label: (context) => {
            const label = context.label || '';
            const value = context.parsed;
            const total = context.dataset.data.reduce((a: number, b: number) => a + b, 0);
            const percentage = ((value / total) * 100).toFixed(1);
            return `${label}: ${value.toLocaleString()} (${percentage}%)`;
          }
        }
      }
    }
  };

  constructor(private movimientosService: MovimientosService) {
    // Debounce para filtros

  }

  ngOnInit(): void {
    this.initializeDates();
    this.loadOptions();
    this.loadData();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private initializeDates(): void {
    const today = new Date();
    const startDate = new Date('2014-01-01'); // Cambiar a 2014
    const endDate = new Date('2016-12-31'); // Cambiar a 2024
    this.filtros.fechaHasta = endDate.toISOString().split('T')[0];
    this.filtros.fechaDesde = startDate.toISOString().split('T')[0];
  }

  private loadOptions(): void {
    // Cargar proveedores
    this.movimientosService.getOptions('proveedores').subscribe(response => {
      if (response.success) {
        this.proveedoresOptions = response.data.map(item => ({
          value: String(item.value),
          label: item.label
        }));
      }
    });

    // Cargar tipos de transacción
    this.movimientosService.getOptions('tipos').subscribe(response => {
      if (response.success) {
        this.tiposOptions = response.data.map(item => ({
          value: String(item.value),
          label: item.label
        }));
      }
    });

    // Cargar clientes
    this.movimientosService.getOptions('clientes').subscribe(response => {
      if (response.success) {
        this.clientesOptions = response.data.map(item => ({
          value: String(item.value),
          label: item.label
        }));
      }
    });
  }

  onFilterChange(): void {
  }

  resetFilters(): void {
    this.filtros = {
      fechaDesde: null,
      fechaHasta: null,
      cliente: null,
      proveedor: null,
      tipo: null
    };
    this.initializeDates();
    this.loadData();
  }

  public loadData(): void {
    this.loading = true;
    this.error = null;

    // Calcular rango de fechas
    const fechaDesde = this.filtros.fechaDesde ? new Date(this.filtros.fechaDesde) : null;
    const fechaHasta = this.filtros.fechaHasta ? new Date(this.filtros.fechaHasta) : new Date();
    let granularity: 'month' | 'year' = 'month';

    if (fechaDesde && fechaHasta) {
      const diffMonths = (fechaHasta.getFullYear() - fechaDesde.getFullYear()) * 12
        + (fechaHasta.getMonth() - fechaDesde.getMonth()) + 1;

      // Si más de 24 meses, pasar a anual
      if (diffMonths > 24) {
        granularity = 'year';
      }
    }

    // Cargar resumen
    this.movimientosService.getSummary(this.filtros).subscribe({
      next: (response) => {
        if (response.success) {
          this.kpis = response.kpis;
          this.topProveedores = response.topProveedores;
          this.topClientes = response.topClientes;
          this.tiposTransaccion = response.tiposTransaccion;
          this.updateCharts();
        } else {
          this.error = 'Error al cargar los datos del resumen';
        }
      },
      error: (err) => {
        console.error('Error loading summary:', err);
        this.error = 'Error de conexión con el servidor';
        this.loading = false;
      }
    });

    // Cargar evolución temporal con granularidad automática
    this.movimientosService.getTimeline({
      ...this.filtros,
      granularity
    }).subscribe({
      next: (response) => {
        if (response.success) {
          this.updateTimelineChart(response.data, granularity);
        }
        this.loading = false;
      },
      error: (err) => {
        console.error('Error loading timeline:', err);
        this.loading = false;
      }
    });
  }
  private updateCharts(): void {
    // Gráfico de tipos de transacción (donut)
    this.donutChartData = {
      labels: this.tiposTransaccion.map(t => t.tipo),
      datasets: [{
        data: this.tiposTransaccion.map(t => t.total),
        backgroundColor: [
          '#FF6384',
          '#36A2EB',
          '#FFCE56',
          '#4BC0C0',
          '#9966FF',
          '#FF9F40',
          '#FF6384',
          '#C9CBCF'
        ]
      }]
    };

    // Gráfico de top proveedores
    this.proveedoresChartData = {
      labels: this.topProveedores.slice(0, 10).map(p => p.nombre),
      datasets: [{
        label: 'Movimientos',
        data: this.topProveedores.slice(0, 10).map(p => p.total),
        backgroundColor: '#36A2EB',
        borderColor: '#36A2EB',
        borderWidth: 1
      }]
    };

    // Gráfico de top clientes
    this.clientesChartData = {
      labels: this.topClientes.slice(0, 10).map(c => c.nombre),
      datasets: [{
        label: 'Movimientos',
        data: this.topClientes.slice(0, 10).map(c => c.total),
        backgroundColor: '#4BC0C0',
        borderColor: '#4BC0C0',
        borderWidth: 1
      }]
    };
  }
  private updateTimelineChart(
    timelineData: Array<{ fecha: string, total: number, anio?: number, mes?: number }>,
    granularity: 'month' | 'year' = 'month'
  ): void {
    if (!timelineData || timelineData.length === 0) {
      this.lineChartData = { labels: [], datasets: [] };
      return;
    }

    const monthNames = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

    let labels: string[] = [];
    let dataValues: number[] = [];

    if (granularity === 'month') {
      // Etiquetas por mes
      labels = timelineData.map(item => {
        if (item.anio && item.mes) {
          return `${monthNames[item.mes - 1]} ${item.anio}`;
        } else {
          const date = new Date(item.fecha);
          return date.toLocaleDateString('es-ES', { year: 'numeric', month: 'short' });
        }
      });
      dataValues = timelineData.map(item => Number(item.total) || 0);
    } else if (granularity === 'year') {
      // Agrupar por año
      const grouped: { [anio: number]: number } = {};
      timelineData.forEach(item => {
        const year = item.anio ?? new Date(item.fecha).getFullYear();
        grouped[year] = (grouped[year] || 0) + (Number(item.total) || 0);
      });

      labels = Object.keys(grouped).sort().map(y => y);
      dataValues = labels.map(y => grouped[Number(y)]);
    }

    this.lineChartData = {
      labels,
      datasets: [{
        label: granularity === 'month' ? 'Movimientos Mensuales' : 'Movimientos Anuales',
        data: dataValues,
        borderColor: '#667eea',
        backgroundColor: 'rgba(102, 126, 234, 0.1)',
        fill: true,
        tension: 0.3,
        pointBackgroundColor: '#667eea',
        pointBorderColor: '#667eea',
        pointRadius: 4,
        pointHoverRadius: 6
      }]
    };
  }
  // Helpers para template
  formatNumber(value: number): string {
    return new Intl.NumberFormat('es-ES').format(value);
  }

  getCurrentDate(): string {
    return new Date().toLocaleDateString('es-ES');
  }

  getChangeClass(value: number): string {
    return value >= 0 ? 'positive' : 'negative';
  }

  getChangeIcon(value: number): string {
    return value >= 0 ? '↗' : '↘';
  }
}
