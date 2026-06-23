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
  private autoTriggerSub?: Subscription;
  private countdownSub?: Subscription;

  readonly PASSKEY = 'ravi@123';
  readonly AUTO_INTERVAL_SECONDS = 600;

  isLoggedIn = false;
  passkeyInput = '';
  passkeyError = '';

  autoTriggerEnabled = false;
  nextRunInSeconds = 600;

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

  restoreLoginState(): void {
    this.isLoggedIn = localStorage.getItem('render_ping_logged_in') === 'true';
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
    localStorage.removeItem('render_ping_logged_in');
  }

  runAllNow(): void {
    this.updateAllCardsLoading(true);

    this.pingService.pingAll().subscribe(results => {
      results.forEach(result => this.applyPingResult(result));
      this.persistLogs();
    });
  }

  runSingleNow(card: ServiceCard): void {
    this.setCardLoading(card.key, true);

    this.pingService.pingOne(card).subscribe(result => {
      this.applyPingResult(result);
      this.persistLogs();
    });
  }

  startAutoTrigger(): void {
    if (this.autoTriggerEnabled) return;

    this.autoTriggerEnabled = true;
    this.nextRunInSeconds = this.AUTO_INTERVAL_SECONDS;

    this.autoTriggerSub?.unsubscribe();
    this.countdownSub?.unsubscribe();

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
    this.autoTriggerSub?.unsubscribe();
    this.countdownSub?.unsubscribe();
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

      const updatedLogs = [newLog, ...card.logs].slice(0, 100);

      return {
        ...card,
        loading: false,
        lastCalledAt: result.calledAt,
        totalCalls: card.totalCalls + 1,
        successCount: result.success ? card.successCount + 1 : card.successCount,
        failureCount: !result.success ? card.failureCount + 1 : card.failureCount,
        logs: updatedLogs
      };
    });
  }

  updateAllCardsLoading(loading: boolean): void {
    this.cards = this.cards.map(card => ({
      ...card,
      loading
    }));
  }

  setCardLoading(cardKey: string, loading: boolean): void {
    this.cards = this.cards.map(card =>
      card.key === cardKey ? { ...card, loading } : card
    );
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

  restoreLogs(): void {
    const raw = localStorage.getItem('render_ping_logs');
    if (!raw) return;

    try {
      const parsed = JSON.parse(raw);

      this.cards = this.cards.map(card => {
        const saved = parsed.find((item: any) => item.key === card.key);
        if (!saved) return card;

        return {
          ...card,
          logs: saved.logs || [],
          lastCalledAt: saved.lastCalledAt || null,
          totalCalls: saved.totalCalls || 0,
          successCount: saved.successCount || 0,
          failureCount: saved.failureCount || 0
        };
      });
    } catch {
      localStorage.removeItem('render_ping_logs');
    }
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
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  ngOnDestroy(): void {
    this.autoTriggerSub?.unsubscribe();
    this.countdownSub?.unsubscribe();
  }
}