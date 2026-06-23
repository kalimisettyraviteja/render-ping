import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of, forkJoin } from 'rxjs';
import { catchError, map } from 'rxjs/operators';

export interface ServiceItem {
  key: string;
  name: string;
  url: string;
}

export interface PingResult {
  serviceKey: string;
  serviceName: string;
  success: boolean;
  calledAt: string;
  message: string;
}

@Injectable({
  providedIn: 'root'
})
export class PingService {
  private http = inject(HttpClient);

  readonly services: ServiceItem[] = [
    { key: 'eureka', name: 'Eureka Server', url: 'https://eureka-server-b0rq.onrender.com/ping' },
    { key: 'gateway', name: 'API Gateway', url: 'https://api-gateway-ftbf.onrender.com/ping' },
    { key: 'user', name: 'User Service', url: 'https://user-service-34dd.onrender.com/ping' },
    { key: 'restaurant', name: 'Restaurant Service', url: 'https://restaurant-service-i0w7.onrender.com/ping' },
    { key: 'order', name: 'Order Service', url: 'https://order-service-nq9z.onrender.com/ping' }
  ];

  pingOne(service: ServiceItem): Observable<PingResult> {
    const calledAt = new Date().toLocaleString();

    return this.http.get(service.url, { responseType: 'text' }).pipe(
      map((response) => ({
        serviceKey: service.key,
        serviceName: service.name,
        success: true,
        calledAt,
        message: typeof response === 'string' ? response : 'Success'
      })),
      catchError((error) =>
        of({
          serviceKey: service.key,
          serviceName: service.name,
          success: false,
          calledAt,
          message: error?.status
            ? `Request failed (${error.status})`
            : 'Request failed'
        })
      )
    );
  }

  pingAll(): Observable<PingResult[]> {
    return forkJoin(this.services.map(service => this.pingOne(service)));
  }
}