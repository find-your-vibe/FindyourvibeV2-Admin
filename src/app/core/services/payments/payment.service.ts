import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment';
import { EventItem } from '../events/event.service';

export interface Coordinates {
  lat: number;
  lng: number;
}

export interface Ticket {
  title: string;
  occupancy: number;
  seats: number;
  description: string;
  _id?: string;
  seatsLeft: number;
  quantity: number;
  price: number;
  originalPrice?: number;
  discountPercentage?: number;
  discountedPrice?: number;
  ticketDate: Date | null;
}

export interface Transaction {
  _id: string;
  createdAt: string;
  eventId: EventItem | null;
  receipt: string;
  rzp_order_id: string;
  status: 'pending' | 'success' | 'failed';
  tickets: Ticket[];
  title: string;
  totalAmount: number;
  transactionType: 'online' | 'offline';
  updatedAt: string;
  userId?: {
    _id: string;
    username?: string;
    name?: string;
    email: string;
    phone: string;
  } | null;
  customerInfo?: {
    name: string;
    email: string;
    phone: string;
  };
  pendingReminderCount?: number;
  lastPendingReminderSentAt?: string | null;
  __v?: number;
}

export interface TransactionResponse {
  success: boolean;
  data: Transaction[];
  pagination?: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export interface ReminderDiagnostics {
  totalPendingLast7Days: number;
  waitingInitialDelay30m: number;
  in24hReminderCooldown: number;
  maxRemindersReached: number;
  excludedOrderType: number;
}

export interface ReminderRunDetail {
  id: string;
  eventId?: string | null;
  eventTitle?: string;
  eventStatus?: string;
  status: 'sent' | 'skipped' | 'failed';
  reason?: string;
  whatsapp?: boolean;
  email?: boolean;
  whatsappError?: string;
  emailError?: string;
  error?: string;
}

export interface ReminderRunSummary {
  found: number;
  sent: number;
  skipped: number;
  failed: number;
  skippedRun?: boolean;
  details?: ReminderRunDetail[];
  diagnostics?: ReminderDiagnostics | null;
}

export interface ReminderRunResponse {
  success: boolean;
  data: ReminderRunSummary;
}

@Injectable({
  providedIn: 'root'
})
export class PaymentService {
  private baseUrl = environment.apiUrl.onlinePayment;

  constructor(private http: HttpClient) {}

  // Create a new order
  createOrder(orderData: any): Observable<{ order_id: string; amount: number }> {
    return this.http.post<{ order_id: string; amount: number }>(`${this.baseUrl}/create`, orderData);
  }

  // Verify the payment
  verifyPayment(paymentData: any): Observable<{ success: boolean; message: string }> {
    return this.http.post<{ success: boolean; message: string }>(`${this.baseUrl}/verify`, paymentData);
  }

  // Get all transactions (for admin) with pagination and search
  getAllTransactions(
    page: number = 1,
    limit: number = 10,
    search: string = '',
    status: string = 'all'
  ): Observable<TransactionResponse> {
    let params = new HttpParams()
      .set('page', page.toString())
      .set('limit', limit.toString());

    if (search) {
      params = params.set('search', search);
    }

    if (status && status !== 'all') {
      params = params.set('status', status);
    }

    return this.http.get<TransactionResponse>(`${this.baseUrl}/`, { params });
  }

  // Manually trigger pending payment reminders (admin only)
  triggerPendingPaymentReminders(force: boolean = false): Observable<ReminderRunResponse> {
    return this.http.post<ReminderRunResponse>(
      `${this.baseUrl}/reminders/run`,
      force ? { force: true } : {}
    );
  }
}
