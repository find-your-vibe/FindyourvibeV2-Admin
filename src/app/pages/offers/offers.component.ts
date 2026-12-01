import { Component, OnInit } from '@angular/core';
import { Offer, OfferService, OfferPaginationOptions } from '../../core/services/offers/offer.service';

@Component({
  selector: 'app-admin-offers',
  templateUrl: './offers.component.html',
  styleUrls: ['./offers.component.css']
})
export class OffersComponent implements OnInit {
  offers: Offer[] = [];
  isLoading = true;
  currentPage = 1;
  itemsPerPage = 10;
  totalItems = 0;
  totalPages = 0;
  searchTerm = '';

  constructor(private offerService: OfferService) {}

  ngOnInit(): void {
    this.loadOffers();
  }

  loadOffers(): void {
    this.isLoading = true;
    const params: OfferPaginationOptions = {
      page: this.currentPage,
      limit: this.itemsPerPage,
      search: this.searchTerm || undefined
    };

    this.offerService.getOffers(params).subscribe({
      next: (response) => {
        this.offers = response.data || [];
        this.totalItems = response.pagination?.total ?? (response.data?.length || 0);
        this.totalPages = response.pagination?.totalPages ?? (this.totalItems > 0 ? Math.ceil(this.totalItems / this.itemsPerPage) : 0);
        this.isLoading = false;
      },
      error: (err) => {
        console.error('Error loading offers:', err);
        this.isLoading = false;
      }
    });
  }

  searchOffers(): void {
    this.currentPage = 1; // Reset to first page when searching
    this.loadOffers();
  }

  clearSearch(): void {
    this.searchTerm = '';
    this.searchOffers();
  }

  toggleOfferStatus(offer: Offer): void {
    const newStatus = offer.status === 'active' ? 'inactive' : 'active';
    if (!confirm(`Are you sure you want to change the status of this offer to ${newStatus}?`)) {
      return;
    }
    this.offerService.editOffer(offer._id!, { status: newStatus }).subscribe({
      next: () => {
        offer.status = newStatus;
      },
      error: (err) => {
        console.error('Error updating offer status:', err);
      }
    });
  }

  pageChanged(page: number): void {
    if (page < 1 || page > this.totalPages || page === this.currentPage) return;
    this.currentPage = page;
    this.loadOffers();
  }

  getPageNumbers(): number[] {
    const pages: number[] = [];
    const maxVisiblePages = 5;

    if (this.totalPages <= maxVisiblePages) {
      for (let i = 1; i <= this.totalPages; i++) {
        pages.push(i);
      }
    } else {
      let startPage: number, endPage: number;

      if (this.currentPage <= Math.ceil(maxVisiblePages / 2)) {
        startPage = 1;
        endPage = maxVisiblePages;
      } else if (this.currentPage + Math.floor(maxVisiblePages / 2) >= this.totalPages) {
        startPage = this.totalPages - maxVisiblePages + 1;
        endPage = this.totalPages;
      } else {
        startPage = this.currentPage - Math.floor(maxVisiblePages / 2);
        endPage = this.currentPage + Math.floor(maxVisiblePages / 2);
      }

      for (let i = startPage; i <= endPage; i++) {
        pages.push(i);
      }
    }

    return pages;
  }

  getMinValue(a: number, b: number): number {
    return Math.min(a, b);
  }
}
