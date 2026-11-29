# ShopLedger – Historical Invoice Pricing Compatibility

ShopLedger is a legacy Point of Sale (POS) application built with Node.js and Express. It supports product management, customer records, order processing, inventory updates, coupon discounts, GST calculations, and invoice generation.

## Project Overview

This project improves the reliability of invoice generation by ensuring that historical invoices retain the pricing and tax information recorded when an order was created.

Previously, invoice calculations could change when coupon rules or GST configuration were updated. This could cause differences between the original checkout totals and the subsequently generated invoice.

## Problem Addressed

Historical invoices should reflect the original transaction, not current pricing or tax configuration.

The improvements address:

- Invoice totals changing when coupon rules expire or are modified.
- GST calculations changing when tax configuration changes.
- Missing historical pricing information in older orders.
- Differences between checkout calculations and invoice calculations.

## Solution Implemented

### 1. Pricing Snapshot

- Stores a pricing snapshot when a new order is created.
- Preserves subtotal, discount, taxable amount, GST, and total.
- Stores individual item-level pricing and GST details.
- Uses the saved snapshot when generating the invoice.

### 2. Historical Invoice Compatibility

Invoice generation follows this priority:

1. Uses the complete saved pricing snapshot when available.
2. Uses
