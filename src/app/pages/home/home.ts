import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Subscription, interval } from 'rxjs';
import { PingResult, PingService, ServiceItem } from '../../services/ping';

interface LogEntry {
  id: string;
  calledAt: string;
  success: boolean;
  message: string;
}

interface ServiceCard extends ServiceItem {
  logs: LogEntry[];
  loading: boolean;
  lastCalledAt: string | null;
  totalCalls: number;
  successCount: number;
  failureCount: number;
}

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './home.html',
  styleUrl: './home.css'
})
export class Home implements OnInit, OnDestroy {
  private pingService = inject(PingService);
  private countdownSub?: Subscription;
  private autoTriggerSub?: Subscription;

  readonly PASSKEY = 'ravi@123';
  readonly AUTO_INTERVAL_SECONDS = 600;

  isLoggedIn = false;
  passkeyInput = '';
  passkeyError = '';

  autoTriggerEnabled = false;
  nextRunInSeconds = this.AUTO_INTERVAL_SECONDS;

  cards: ServiceCard[] = [];

  ngOnInit(): void {
    this.initializeCards();
    this.restoreLoginState();
    this.restoreLogs();
  }

  initializeCards(): void {
    this.cards = this.pingService.services.map(service => ({
      ...service,
      logs: [],
      loading: false,
      lastCalledAt: null,
      totalCalls: 0,
      successCount: 0,
      failureCount: 0
    }));
  }

  login(): void {
    if (this.passkeyInput.trim() === this.PASSKEY) {
      this.isLoggedIn = true;
      this.passkeyError = '';
      this.passkeyInput = '';
      localStorage.setItem('render_ping_logged_in', 'true');
    } else {
      this.passkeyError = 'Wrong passkey. Please enter the correct one.';
    }
  }

  logout(): void {
    this.stopAutoTrigger();
    this.isLoggedIn = false;
    this.passkeyInput = '';
    this.passkeyError = '';
    this.cards = this.cards.map(card => ({
      ...card,
      logs: [],
      loading: false,
      lastCalledAt: null,
      totalCalls: 0,
      successCount: 0,
      failureCount: 0
    }));
    localStorage.removeItem('render_ping_logged_in');
    localStorage.removeItem('render_ping_logs');
  }

  restoreLoginState(): void {
    this.isLoggedIn = localStorage.getItem('render_ping_logged_in') === 'true';
  }

  restoreLogs(): void {
    const raw = localStorage.getItem('render_ping_logs');
    if (!raw) return;

    try {
      const parsed = JSON.parse(raw);

      this.cards = this.cards.map(card => {
        const matched = parsed.find((item: any) => item.key === card.key);
        if (!matched) return card;

        return {
          ...card,
          logs: matched.logs || [],
          lastCalledAt: matched.lastCalledAt || null,
          totalCalls: matched.totalCalls || 0,
          successCount: matched.successCount || 0,
          failureCount: matched.failureCount || 0
        };
      });
    } catch {
      localStorage.removeItem('render_ping_logs');
    }
  }

  persistLogs(): void {
    const data = this.cards.map(card => ({
      key: card.key,
      logs: card.logs,
      lastCalledAt: card.lastCalledAt,
      totalCalls: card.totalCalls,
      successCount: card.successCount,
      failureCount: card.failureCount
    }));

    localStorage.setItem('render_ping_logs', JSON.stringify(data));
  }

  runAllNow(): void {
    this.cards = this.cards.map(card => ({
      ...card,
      loading: true
    }));

    this.pingService.pingAll().subscribe(results => {
      results.forEach(result => this.applyPingResult(result));
      this.persistLogs();

      if (this.autoTriggerEnabled) {
        this.nextRunInSeconds = this.AUTO_INTERVAL_SECONDS;
      }
    });
  }

  runSingleNow(card: ServiceCard): void {
    this.cards = this.cards.map(item =>
      item.key === card.key ? { ...item, loading: true } : item
    );

    this.pingService.pingOne(card).subscribe(result => {
      this.applyPingResult(result);
      this.persistLogs();
    });
  }

  applyPingResult(result: PingResult): void {
    this.cards = this.cards.map(card => {
      if (card.key !== result.serviceKey) {
        return card;
      }

      const newLog: LogEntry = {
        id: `${Date.now()}-${Math.random()}`,
        calledAt: result.calledAt,
        success: result.success,
        message: result.message
      };

      return {
        ...card,
        loading: false,
        lastCalledAt: result.calledAt,
        totalCalls: card.totalCalls + 1,
        successCount: result.success ? card.successCount + 1 : card.successCount,
        failureCount: result.success ? card.failureCount : card.failureCount + 1,
        logs: [newLog, ...card.logs].slice(0, 100)
      };
    });
  }

  startAutoTrigger(): void {
    if (this.autoTriggerEnabled) return;

    this.autoTriggerEnabled = true;
    this.nextRunInSeconds = this.AUTO_INTERVAL_SECONDS;

    this.countdownSub?.unsubscribe();
    this.autoTriggerSub?.unsubscribe();

    this.countdownSub = interval(1000).subscribe(() => {
      if (!this.autoTriggerEnabled) return;

      if (this.nextRunInSeconds > 0) {
        this.nextRunInSeconds = this.nextRunInSeconds - 1;
      }
    });

    this.autoTriggerSub = interval(this.AUTO_INTERVAL_SECONDS * 1000).subscribe(() => {
      this.runAllNow();
      this.nextRunInSeconds = this.AUTO_INTERVAL_SECONDS;
    });
  }

  stopAutoTrigger(): void {
    this.autoTriggerEnabled = false;
    this.countdownSub?.unsubscribe();
    this.autoTriggerSub?.unsubscribe();
  }

  clearLogs(): void {
    this.cards = this.cards.map(card => ({
      ...card,
      logs: [],
      lastCalledAt: null,
      totalCalls: 0,
      successCount: 0,
      failureCount: 0
    }));

    localStorage.removeItem('render_ping_logs');
  }

  formatCountdown(totalSeconds: number): string {
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }

  ngOnDestroy(): void {
    this.countdownSub?.unsubscribe();
    this.autoTriggerSub?.unsubscribe();
  }
}