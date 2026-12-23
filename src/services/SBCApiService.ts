import { ApiService } from './ApiService';
import { ApiResponse } from './ApiResponse';
import { currentReplay } from './sessionReplay';
import type { ImpactPayMethod, ImpactProfileInput, ImpactProjectContent, ImpactShowcaseKind } from '../types/impact';

/** Name, phone and email typed at the top of a support request. */
export type SupportContact = { name: string; phone: string; email: string };
// import { getPaymentUrl, getBaseUrl } from '../utils/apiHelpers';

/**
 * SBC API Service with all endpoint methods
 * Comprehensive implementation based on API documentation
 */

/**
 * Public files: Cloudflare R2 behind the media domain since November 2026.
 * Older records still carry the Google Cloud Storage address.
 */
const MEDIA_BASE_URL = (import.meta.env.VITE_MEDIA_BASE_URL || 'https://media.sniperbuisnesscenter.com').replace(/\/+$/, '');
const PUBLIC_FILE_PREFIXES = [
  `${MEDIA_BASE_URL}/`,
  'https://media.sniperbuisnesscenter.com/',
  'https://storage.googleapis.com/sbc-file-storage/',
];

export class SBCApiService extends ApiService {

  // ==================== USER AUTHENTICATION & MANAGEMENT ====================

  /**
   * Login user - supports both email and phone number
   */
  async loginUser(identifier: string, password: string, devicePublicKey?: string | null): Promise<ApiResponse> {
    // Determine if identifier is email or phone number
    const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier);
    const isPhone = /^\+?[\d\s-()]+$/.test(identifier) && identifier.replace(/\D/g, '').length >= 8;
    
    // An unpaid, unverified account signs in with the password only: the browser's key goes along.
    const body: { email?: string; phoneNumber?: string; password: string; devicePublicKey?: string } = { password };
    if (devicePublicKey) body.devicePublicKey = devicePublicKey;
    
    if (isEmail) {
      body.email = identifier;
    } else if (isPhone) {
      body.phoneNumber = identifier;
    } else {
      // Default to email for backward compatibility
      body.email = identifier;
    }

    return await this.post('/users/login', {
      body,
      requiresAuth: false
    });
  }

  /**
   * Register new user
   */
  async registerUser(userData: {
    email: string;
    password: string;
    firstName: string;
    lastName: string;
    phoneNumber?: string;
    referralCode?: string;
    /** Both must be true: the sign-up refuses to go on without them (APDP). */
    consents?: { privacy: boolean; dataTransfer: boolean };
    /** The browser's signing key: sign-up now opens the session at once (no code). */
    devicePublicKey?: string | null;
  }): Promise<ApiResponse> {
    return await this.post('/users/register', {
      body: userData,
      requiresAuth: false
    });
  }

  /** Email verified after payment: the code to the account's e-mail (sent again when asked). */
  async requestEmailVerification(): Promise<ApiResponse> {
    return await this.post('/users/me/verify-email/request', { body: {} });
  }

  async confirmEmailVerification(code: string): Promise<ApiResponse> {
    return await this.post('/users/me/verify-email/confirm', { body: { code } });
  }

  /** A mistyped address, corrected before it was ever verified (password required). */
  async correctUnverifiedEmail(email: string, password: string): Promise<ApiResponse> {
    return await this.post('/users/me/verify-email/correct', { body: { email, password } });
  }

  /**
   * Verify OTP for registration/login
   */
  async verifyOtp(userId: string, otp: string, devicePublicKey?: string | null): Promise<ApiResponse> {
    return await this.post('/users/verify-otp', {
      // Security plan Phase 9: this browser's signing key, bound to the token the server issues.
      body: devicePublicKey ? { userId, otpCode: otp, devicePublicKey } : { userId, otpCode: otp },
      requiresAuth: false
    });
  }

  /**
   * Resend verification OTP
   */
  async resendVerificationOtp(userId: string, email: string, purpose: string): Promise<ApiResponse> {
    return await this.post('/users/resend-otp', {
      body: { userId, email, purpose },
      requiresAuth: false
    });
  }

  /**
   * Resend OTP with enhanced options (supports identifier and channel override)
   */
  async resendOtpEnhanced(options: {
    identifier?: string;
    email?: string; // Legacy support
    purpose: string;
    channel?: 'email' | 'whatsapp';
    userId?: string;
  }): Promise<ApiResponse> {
    return await this.post('/users/resend-otp', {
      body: options,
      requiresAuth: false
    });
  }

  /**
   * Get user profile
   */
  async getUserProfile(): Promise<ApiResponse> {
    return await this.get('/users/me');
  }

  /**
   * Update user profile
   */
  async updateUserProfile(updates: Record<string, any>): Promise<ApiResponse> {
    return await this.put('/users/me', { body: updates });
  }

  // ==================== PERSONAL DATA (APDP) ====================

  /** Records that the member accepts the privacy policy and the transfer of data outside Benin. */
  async recordConsents(consents: { privacy: true; dataTransfer?: true }): Promise<ApiResponse> {
    return await this.post('/users/me/consents', { body: consents });
  }

  /** Deletes the account for good. 400 with a French message when the password is wrong. */
  async deleteMyAccount(password: string): Promise<ApiResponse> {
    return await this.post('/users/me/delete-account', { body: { password } });
  }

  /** Everything SBC holds on the member, as a JSON file (fetched with the token, see MyData). */
  getDataExportUrl(): string {
    return `${this.baseUrl}/users/me/data-export`;
  }

  /**
   * Upload user avatar
   */
  async uploadAvatar(file: File | string, fileName?: string): Promise<ApiResponse> {
    if (file instanceof File) {
      // Standard file upload
      return await this.uploadFiles({
        endpoint: '/users/me/avatar',
        files: [file],
        fieldName: 'avatar'
      });
    } else {
      // Base64 upload for web (if needed)
      return await this.post('/users/me/avatar-base64', {
        body: {
          avatarBase64: file,
          fileName: fileName || 'avatar.jpg'
        }
      });
    }
  }

  /**
   * Get user profile by ID
   */
  async getUserProfileById(userId: string): Promise<ApiResponse> {
    return await this.get(`/users/${userId}`);
  }

  /**
   * Logout user
   */
  async logoutUser(): Promise<ApiResponse> {
    return await this.post('/users/logout', { body: {} });
  }

  /**
   * Get affiliation info by referral code
   */
  async getAffiliationInfo(code: string): Promise<ApiResponse> {
    return await this.get('/users/get-affiliation', {
      queryParameters: { referralCode: code },
      requiresAuth: false
    });
  }

  /**
   * Get my affiliator
   */
  async getMyAffiliator(): Promise<ApiResponse> {
    return await this.get('/users/affiliator');
  }

  /**
   * Get referral stats
   */
  async getReferralStats(): Promise<ApiResponse> {
    return await this.get('/users/get-referals');
  }

  /**
   * Monthly affiliate leaderboard ("Classement Général"). Same payload for
   * every caller — the server caches one snapshot for an hour.
   */
  async getLeaderboard(): Promise<ApiResponse> {
    return await this.get('/users/leaderboard');
  }

  /** Countries ranked this month, plus each country's top 10. */
  async getCountryLeaderboard(): Promise<ApiResponse> {
    return await this.get('/users/leaderboard/countries');
  }

  /** The viewer's direct filleuls ranked by their own paid filleuls this month. */
  async getMyFilleulsLeaderboard(): Promise<ApiResponse> {
    return await this.get('/users/leaderboard/filleuls');
  }

  /**
   * Get referred users
   */
  async getReferredUsers(filters?: Record<string, any>): Promise<ApiResponse> {
    return await this.get('/users/get-refered-users', {
      queryParameters: filters
    });
  }

  /**
   * Get user products
   */
  async getUserProducts(filters?: Record<string, any>): Promise<ApiResponse> {
    return await this.get('/products/user', {
      queryParameters: filters
    });
  }

  // ==================== PASSWORD MANAGEMENT ====================

  /**
   * Request password reset OTP (enhanced with channel support)
   */
  async requestPasswordResetOtp(identifier: string, channel?: 'email' | 'whatsapp'): Promise<ApiResponse> {
    const body: any = { identifier };
    if (channel) {
      body.channel = channel;
    }
    return await this.post('/users/request-password-reset-otp', {
      body,
      requiresAuth: false
    });
  }

  /**
   * Verify password reset OTP
   */
  async verifyPasswordResetOtp(email: string, otpCode: string): Promise<ApiResponse> {
    return await this.post('/users/verify-password-reset-otp', {
      body: { email, otpCode },
      requiresAuth: false
    });
  }

  /**
   * Reset password
   */
  async resetPassword(email: string, passwordResetToken: string, newPassword: string, authCode?: string): Promise<ApiResponse> {
    // A member with an authenticator app also sends its code (403 AUTHENTICATOR_CODE_REQUIRED otherwise).
    return await this.post('/users/reset-password', {
      body: authCode ? { email, passwordResetToken, newPassword, authCode } : { email, passwordResetToken, newPassword },
      requiresAuth: false
    });
  }

  // ==================== EMAIL MANAGEMENT ====================

  /**
   * Request email change OTP: the code goes to the NEW address. The server
   * checks the password; a resend from the code screen sends none, which is
   * accepted while the previous code for that address is still valid.
   */
  async requestEmailChangeOtp(newEmail: string, password?: string, authCode?: string): Promise<ApiResponse> {
    // A member with an authenticator app also sends its code (403 AUTHENTICATOR_CODE_REQUIRED otherwise).
    return await this.post('/users/request-change-email', {
      body: { newEmail, ...(password ? { password } : {}), ...(authCode ? { authCode } : {}) }
    });
  }

  /**
   * Confirm email change
   */
  async confirmEmailChange(newEmail: string, otpCode: string): Promise<ApiResponse> {
    return await this.post('/users/confirm-change-email', {
      body: { newEmail, otpCode }
    });
  }

  /**
   * Verify email change
   */
  async verifyEmailChange(newEmail: string, otp: string): Promise<ApiResponse> {
    return await this.post('/users/verify-email-change', {
      body: { newEmail, otp }
    });
  }

  /**
   * Resend OTP by email
   */
  async resendOtpByEmail(email: string, purpose: string): Promise<ApiResponse> {
    return await this.post('/users/resend-otp', {
      body: { email, purpose }
    });
  }

  // ==================== PHONE NUMBER MANAGEMENT ====================

  /**
   * Request phone number change OTP
   */
  async requestPhoneChangeOtp(newPhoneNumber: string, authCode?: string): Promise<ApiResponse> {
    // A member with an authenticator app also sends its code; a resend for the same number needs none.
    return await this.post('/users/request-change-phone', {
      body: authCode ? { newPhoneNumber, authCode } : { newPhoneNumber }
    });
  }

  /**
   * Confirm phone number change
   */
  async confirmPhoneChange(newPhoneNumber: string, otpCode: string): Promise<ApiResponse> {
    return await this.post('/users/confirm-change-phone', {
      body: { newPhoneNumber, otpCode }
    });
  }

  // ==================== PRODUCTS ====================

  /**
   * Get products with search/filter
   */
  async getProducts(filters?: Record<string, any>): Promise<ApiResponse> {
    return await this.get('/products/search', {
      queryParameters: filters,
      requiresAuth: false
    });
  }

  /**
   * Get product details
   */
  async getProductDetails(productId: string): Promise<ApiResponse> {
    return await this.get(`/products/${productId}`, {
      requiresAuth: false
    });
  }

  /**
   * Get product ratings
   */
  async getProductRatings(productId: string, page: number = 1, limit: number = 10): Promise<ApiResponse> {
    return await this.get(`/products/${productId}/ratings`, {
      queryParameters: {
        page: page.toString(),
        limit: limit.toString()
      },
      requiresAuth: false
    });
  }

  /**
   * Creates a new product with associated images.
   * Uses multipart/form-data.
   * @param productData - Object containing product details (name, category, subcategory, description, price).
   * @param imageFiles - Array of File objects to upload as product images.
   */
  async createProduct(productData: {
    name: string;
    category: string;
    subcategory: string;
    description: string;
    price: number;
  }, imageFiles: File[]): Promise<ApiResponse> {
    const fields: Record<string, string> = {
      name: productData.name,
      category: productData.category,
      subcategory: productData.subcategory,
      description: productData.description,
      price: productData.price.toString(), // Convert price to string for form data
    };

    return this.uploadFiles({
      endpoint: '/products', // As per prdt.md: POST /api/products
      files: imageFiles,
      fieldName: 'images', // As per prdt.md
      fields: fields,
      httpMethod: 'POST',
    });
  }

  /**
   * Fetches a single product by its ID.
   * @param productId The ID of the product to fetch.
   */
  async getProductById(productId: string): Promise<ApiResponse> {
    return this.get(`/products/${productId}`);
  }

  /**
   * Updates an existing product with new data and optional new images.
   * @param productId The ID of the product to update.
   * @param productData Object containing updated product details.
   * @param newImageFiles Optional array of new File objects to upload.
   *                       If provided, this implies a multipart/form-data request.
   *                       If empty, a JSON PUT request is made for text data only.
   */
  async updateProduct(
    productId: string,
    productData: {
      name?: string;
      category?: string;
      subcategory?: string;
      description?: string;
      price?: number;
      // Add any other fields that can be updated via JSON
    },
    newImageFiles: File[] = [] // Default to empty array if no new images
  ): Promise<ApiResponse> {
    const endpoint = `/products/${productId}`;

    const fields: Record<string, string> = {};
    if (productData.name !== undefined) fields.name = productData.name;
    if (productData.category !== undefined) fields.category = productData.category;
    if (productData.subcategory !== undefined) fields.subcategory = productData.subcategory;
    if (productData.description !== undefined) fields.description = productData.description;
    if (productData.price !== undefined) fields.price = productData.price.toString();

    // If new image files are provided, use multipart/form-data upload method
    // Otherwise, send a standard JSON PUT request
    if (newImageFiles.length > 0) {
      return this.uploadFiles({
        endpoint: endpoint,
        files: newImageFiles,
        fieldName: 'images', // Assuming 'images' is the field name for file uploads
        fields: fields,
        httpMethod: 'PUT', // Specify PUT method for update
      });
    } else {
      return this.put(endpoint, { body: productData });
    }
  }

  /**
   * Delete product
   */
  async deleteProduct(productId: string): Promise<ApiResponse> {
    return await this.delete(`/products/${productId}`);
  }

  /**
   * Rate product
   */
  async rateProduct(productId: string, rating: number, review?: string): Promise<ApiResponse> {
    const body: any = { rating };
    if (review) {
      body.review = review;
    }
    return await this.post(`/products/${productId}/ratings`, { body });
  }

  /**
   * Delete rating
   */
  async deleteRating(ratingId: string): Promise<ApiResponse> {
    return await this.delete(`/products/ratings/${ratingId}`);
  }

  /**
   * Mark rating as helpful
   */
  async markRatingHelpful(ratingId: string): Promise<ApiResponse> {
    return await this.post(`/products/ratings/${ratingId}/helpful`, { body: {} });
  }

  // ==================== FLASH SALES ====================

  /**
   * Get active flash sales
   */
  async getFlashSales(): Promise<ApiResponse> {
    return await this.get('/flash-sales', { requiresAuth: false });
  }

  /**
   * Track flash sale view
   */
  async trackFlashSaleView(flashSaleId: string): Promise<ApiResponse> {
    return await this.post(`/flash-sales/${flashSaleId}/track-view`, {
      body: {},
      requiresAuth: false
    });
  }

  /**
   * Track WhatsApp click on flash sale
   */
  async trackFlashSaleWhatsAppClick(flashSaleId: string): Promise<ApiResponse> {
    return await this.post(`/flash-sales/${flashSaleId}/track-whatsapp-click`, {
      body: {},
      requiresAuth: false
    });
  }

  /**
   * Create flash sale
   */
  async createFlashSale(flashSaleData: Record<string, any>): Promise<ApiResponse> {
    return await this.post('/flash-sales', { body: flashSaleData });
  }

  /**
   * Get my flash sales
   */
  async getMyFlashSales(): Promise<ApiResponse> {
    return await this.get('/flash-sales/my');
  }

  /**
   * Update flash sale
   */
  async updateFlashSale(flashSaleId: string, updates: Record<string, any>): Promise<ApiResponse> {
    return await this.put(`/flash-sales/${flashSaleId}`, { body: updates });
  }

  /**
   * Cancel flash sale
   */
  async cancelFlashSale(flashSaleId: string): Promise<ApiResponse> {
    return await this.delete(`/flash-sales/${flashSaleId}`);
  }

  // ==================== CONTACTS ====================

  /**
   * Search contacts
   */
  async searchContacts(filters: Record<string, any>): Promise<ApiResponse> {
    // Filter out empty values to avoid sending empty string parameters
    const queryParams = Object.fromEntries(
      Object.entries(filters)
        .filter(([, value]) => value !== null && value !== undefined && value !== '' && value !== 0)
        .map(([key, value]) => [key, String(value)])
    );
    return await this.get('/contacts/search', {
      queryParameters: queryParams
    });
  }

  /**
   * Export contacts
   */
  async exportContacts(filters: Record<string, any>): Promise<ApiResponse> {
    // Filter out empty values to avoid sending empty string parameters
    const queryParams = Object.fromEntries(
      Object.entries(filters)
        .filter(([, value]) => value !== null && value !== undefined && value !== '' && value !== 0)
        .map(([key, value]) => [key, String(value)])
    );
    return await this.get('/contacts/export', {
      queryParameters: queryParams
    });
  }

  /**
   * Request contacts export OTP
   */
  async requestContactsExportOtp(): Promise<ApiResponse> {
    return await this.post('/contacts/request-otp', { body: {} });
  }

  // ==================== SUBSCRIPTIONS & PAYMENTS ====================

  /**
   * Get subscription plans
   */
  async getSubscriptionPlans(): Promise<ApiResponse> {
    return await this.get('/subscriptions/plans', { requiresAuth: false });
  }

  /**
   * Get current user subscription
   */
  async getCurrentSubscription(): Promise<ApiResponse> {
    return await this.get('/subscriptions');
  }

  /**
   * Get active subscriptions
   */
  async getActiveSubscriptions(): Promise<ApiResponse> {
    return await this.get('/subscriptions/active');
  }

  /**
   * Get expired subscriptions
   */
  async getExpiredSubscriptions(): Promise<ApiResponse> {
    return await this.get('/subscriptions/expired');
  }

  /**
   * Check subscription by type
   */
  async checkSubscription(type: string): Promise<ApiResponse> {
    return await this.get(`/subscriptions/check/${type}`);
  }

  /**
   * Packs and member options with this member's state and prices, in FCFA
   * (traditional) or USD (crypto). Upgrade prices are worked out server-side.
   */
  async getSubscriptionOffers(paymentMethod: 'traditional' | 'crypto' = 'traditional'): Promise<ApiResponse> {
    return await this.get('/subscriptions/offers', {
      queryParameters: { paymentMethod },
      skipDeduplication: true,
    });
  }

  /**
   * Purchase a pack or an option. A higher pack bought by a member who has a
   * lower one is charged as an upgrade by the server. 409: already owned;
   * 403: options need a pack first (French message).
   */
  async purchaseSubscription(planType: string, paymentMethod?: 'traditional' | 'crypto'): Promise<ApiResponse> {
    return await this.post('/subscriptions/purchase', {
      body: paymentMethod ? { planType, paymentMethod } : { planType }
    });
  }

  /**
   * Upgrade subscription
   */
  async upgradeSubscription(): Promise<ApiResponse> {
    return await this.post('/subscriptions/upgrade', { body: {} });
  }

  /**
   * Submit payment details
   */
  async submitPaymentDetails(sessionId: string, paymentData: Record<string, any>): Promise<ApiResponse> {
    return await this.post(`/payments/intents/${sessionId}/submit`, {
      body: paymentData,
      requiresAuth: false
    });
  }

  /**
   * Check payment status
   */
  async checkPaymentStatus(sessionId: string): Promise<ApiResponse> {
    return await this.get(`/payments/intents/${sessionId}/status`, {
      requiresAuth: false
    });
  }

  // ==================== EXTRA WHATSAPP NUMBERS (Pack Winner) ====================

  /** Slots and the numbers in them. Free slots = slots - numbers.length. */
  async getExtraNumbers(): Promise<ApiResponse> {
    return await this.get('/users/me/extra-numbers', { skipDeduplication: true });
  }

  /** Buys one more slot (500 FCFA); returns { sessionId } for the payment page. */
  async purchaseExtraNumberSlot(paymentMethod?: 'traditional' | 'crypto'): Promise<ApiResponse> {
    return await this.post('/users/me/extra-numbers/purchase', {
      body: paymentMethod ? { paymentMethod } : {}
    });
  }

  /** Adds a number to a free slot. `number`: international digits without "+". */
  async addExtraNumber(number: string): Promise<ApiResponse> {
    return await this.post('/users/me/extra-numbers', { body: { number } });
  }

  async deleteExtraNumber(id: string): Promise<ApiResponse> {
    return await this.delete(`/users/me/extra-numbers/${encodeURIComponent(id)}`);
  }

  /**
   * The number prospects see on SBC Network and the sales page. null (or the
   * main number) = the main number; otherwise one of the extra numbers.
   * Answers with the same shape as getExtraNumbers; 400 with a French message.
   */
  async setFeaturedExtraNumber(number: string | null): Promise<ApiResponse> {
    return await this.put('/users/me/extra-numbers/featured', { body: { number } });
  }

  /**
   * The Pack Winner member's canal de vente link ({ link: string | null }).
   * SBC creates it on the canal backend; the app never calls that backend.
   */
  async getCanalDeVente(): Promise<ApiResponse> {
    return await this.get('/users/me/canal-de-vente', { skipDeduplication: true });
  }

  // ==================== PACK WINNER SALES PAGE (public) ====================

  /** A Winner member's sales page (/p/:code). 404 when the code is unknown or not a Winner. */
  async getSalesPage(code: string): Promise<ApiResponse> {
    return await this.get(`/users/sales-page/${encodeURIComponent(code)}`, { requiresAuth: false });
  }

  /**
   * Generate payment URL
   */
  generatePaymentUrl(sessionId: string): string {
    return `${this.baseUrl}/payments/page/${sessionId}`;
  }

  // ==================== TRANSACTIONS & WALLET ====================

  /**
   * Get wallet details
   */
  async getWalletDetails(): Promise<ApiResponse> {
    return await this.get('/wallet/me');
  }

  /**
   * Get transaction history
   */
  async getTransactionHistory(filters?: Record<string, any>): Promise<ApiResponse> {
    return await this.get('/transactions/history', {
      queryParameters: filters
    });
  }

  /**
   * Get transaction stats
   */
  async getTransactionStats(): Promise<ApiResponse> {
    return await this.get('/transactions/stats');
  }

  /**
   * Get transaction by ID
   */
  async getTransactionById(transactionId: string): Promise<ApiResponse> {
    return await this.get(`/transactions/${transactionId}`);
  }

  /**
   * Initiate deposit
   */
  async initiateDeposit(amount: number): Promise<ApiResponse> {
    return await this.post('/transactions/deposit/initiate', {
      body: { amount }
    });
  }

  /**
   * NEW UNIFIED WITHDRAWAL ENDPOINT
   * Initiate withdrawal with explicit withdrawal type (mobile_money or crypto)
   * Supports both mobile money and crypto withdrawals with OTP verification
   */
  async initiateUnifiedWithdrawal(amount: number, withdrawalType: 'mobile_money' | 'crypto'): Promise<ApiResponse> {
    return await this.post('/transactions/withdrawal/initiate', {
      body: { amount, withdrawalType }
    });
  }

  /**
   * LEGACY: Initiate withdrawal (User-initiated as per withdrawal.md)
   * @deprecated Use initiateUnifiedWithdrawal instead
   */
  async initiateWithdrawal(amount: number): Promise<ApiResponse> {
    return await this.post('/transactions/withdrawal/initiate', {
      body: { amount }
    });
  }

  /**
   * Verify withdrawal OTP (supports both mobile money and crypto withdrawals)
   */
  async verifyWithdrawal({ transactionId, verificationCode }: { transactionId: string, verificationCode: string }): Promise<ApiResponse> {
    return await this.post('/transactions/withdrawal/verify', {
      body: { transactionId, verificationCode }
    });
  }

  /**
   * Cancel withdrawal (User-initiated as per withdrawal.md)
   * Note: Can only cancel if status is 'pending' or 'pending_otp_verification'
   * Cannot cancel if admin is processing (pending_admin_approval or processing)
   */
  async cancelWithdrawal(transactionId: string): Promise<ApiResponse> {
    return await this.delete(`/transactions/withdrawal/${transactionId}/cancel`); // Correct endpoint and method
  }

  /**
   * Get ongoing/pending withdrawal transactions for the current user
   * Returns transactions with status: pending, pending_otp_verification, pending_admin_approval, processing
   */
  async getPendingWithdrawals(): Promise<ApiResponse> {
    return await this.get('/transactions/history', {
      queryParameters: {
        type: 'withdrawal',
        status: 'pending,pending_otp_verification,pending_admin_approval,processing'
      }
    });
  }

  /**
   * Process payment
   */
  async processPayment(paymentData: Record<string, any>): Promise<ApiResponse> {
    return await this.post('/transactions/payment', {
      body: paymentData
    });
  }

  /**
   * Sets or changes the Mobile Money number that receives withdrawals: the
   * account password + a code from the authenticator app (or a backup code).
   * 403 `code: AUTHENTICATOR_REQUIRED` when none is set up yet. Replacing a
   * number blocks withdrawals 48 h (`data.withdrawalsLockedUntil`).
   */
  async changeMomo(momoNumber: string, momoOperator: string, password: string, code: string): Promise<ApiResponse> {
    return await this.post('/users/me/momo/change', {
      body: { momoNumber, momoOperator, password, code }
    });
  }

  /**
   * @deprecated The profile save no longer changes the MoMo details (409
   * MOMO_CHANGE_NEEDS_CODE): use changeMomo.
   */
  async updateMomoDetails(momoNumber: string, momoOperator: string): Promise<ApiResponse> {
    return await this.put('/users/me', {
      body: {
        momoNumber,
        momoOperator
      }
    });
  }

  // ==================== NOTIFICATIONS ====================

  /**
   * Get notifications
   */
  async getNotifications(): Promise<ApiResponse> {
    return await this.get('/notifications/me');
  }

  /**
   * Get notification stats
   */
  async getNotificationStats(): Promise<ApiResponse> {
    return await this.get('/notifications/me/stats');
  }

  /**
   * Mark notification as read
   */
  async markNotificationAsRead(notificationId: string): Promise<ApiResponse> {
    return await this.post(`/notifications/${notificationId}/mark-read`, {
      body: {}
    });
  }

  // ==================== SETTINGS & EVENTS ====================

  /**
   * Get app settings
   */
  async getAppSettings(): Promise<ApiResponse> {
    return await this.get('/settings', { requiresAuth: false });
  }

  /**
   * Update settings
   */
  async updateSettings(settings: Record<string, any>): Promise<ApiResponse> {
    return await this.put('/settings', { body: settings });
  }

  /**
   * Upload logo
   */
  async uploadLogo(file: File): Promise<ApiResponse> {
    return await this.uploadFiles({
      endpoint: '/settings/logo',
      files: [file],
      fieldName: 'logo'
    });
  }

  /**
   * Upload terms PDF
   */
  async uploadTermsPdf(file: File): Promise<ApiResponse> {
    return await this.uploadFiles({
      endpoint: '/settings/terms-pdf',
      files: [file],
      fieldName: 'terms'
    });
  }

  /**
   * Upload presentation video
   */
  async uploadPresentationVideo(file: File): Promise<ApiResponse> {
    return await this.uploadFiles({
      endpoint: '/settings/presentation-video',
      files: [file],
      fieldName: 'video'
    });
  }

  /**
   * Upload presentation PDF
   */
  async uploadPresentationPdf(file: File): Promise<ApiResponse> {
    return await this.uploadFiles({
      endpoint: '/settings/presentation-pdf',
      files: [file],
      fieldName: 'pdf'
    });
  }

  /**
   * Upload generic file
   */
  async uploadFile(file: File): Promise<ApiResponse> {
    return await this.uploadFiles({
      endpoint: '/settings/files/upload',
      files: [file],
      fieldName: 'file'
    });
  }

  /**
   * Get events
   */
  async getEvents(): Promise<ApiResponse> {
    return await this.get('/events', { requiresAuth: false });
  }

  /**
   * Get event by ID
   */
  async getEventById(id: string): Promise<ApiResponse> {
    return await this.get(`/events/${id}`, { requiresAuth: false });
  }

  /**
   * Create event
   */
  async createEvent(eventData: Record<string, any>, files?: File[]): Promise<ApiResponse> {
    if (files && files.length > 0) {
      const stringEventData = Object.fromEntries(
        Object.entries(eventData).map(([key, value]) => [key, String(value)])
      );

      return await this.uploadFiles({
        endpoint: '/events',
        files: files,
        fieldName: 'images',
        fields: stringEventData,
        httpMethod: 'POST'
      });
    } else {
      return await this.post('/events', { body: eventData });
    }
  }

  /**
   * Update event
   */
  async updateEvent(id: string, eventData: Record<string, any>, files?: File[]): Promise<ApiResponse> {
    if (files && files.length > 0) {
      const stringEventData = Object.fromEntries(
        Object.entries(eventData).map(([key, value]) => [key, String(value)])
      );

      return await this.uploadFiles({
        endpoint: `/events/${id}`,
        files: files,
        fieldName: 'images',
        fields: stringEventData,
        httpMethod: 'PUT'
      });
    } else {
      return await this.put(`/events/${id}`, { body: eventData });
    }
  }

  /**
   * Delete event
   */
  async deleteEvent(id: string): Promise<ApiResponse> {
    return await this.delete(`/events/${id}`);
  }

  // ==================== TOMBOLA ====================

  /**
   * Get tombolas
   */
  async getTombolas(): Promise<ApiResponse> {
    return await this.get('/tombola', { requiresAuth: false });
  }

  /**
   * Get current tombola
   */
  async getCurrentTombola(): Promise<ApiResponse> {
    return await this.get('/tombola/current', { requiresAuth: false });
  }

  /**
   * Get tombola winners
   */
  async getTombolaWinners(monthId: string): Promise<ApiResponse> {
    return await this.get(`/tombola/${monthId}/winners`, { requiresAuth: false });
  }

  /**
   * Buy tombola ticket
   */
  async buyTombolaTicket(): Promise<ApiResponse> {
    return await this.post('/tombola/current/buy-ticket', { body: {} });
  }

  /**
   * Get my tombola tickets
   */
  async getMyTombolaTickets(): Promise<ApiResponse> {
    return await this.get('/tombola/tickets/me');
  }

  // ==================== SBC IMPACT CHALLENGE ====================
  // tombola-service, behind the gateway at /api/challenges.

  /**
   * The challenge open to votes right now — status active AND between its start
   * and end dates — with its approved entrepreneurs: { challenge, entrepreneurs }.
   * 404 means no challenge is running, not an error.
   */
  async getCurrentImpactChallenge(): Promise<ApiResponse> {
    return await this.get('/challenges/current', { requiresAuth: false });
  }

  /** Live ranking: { entrepreneurs: [{ _id, name, projectName, voteCount, rank, ... }], lastUpdated }. */
  async getImpactChallengeLeaderboard(challengeId: string): Promise<ApiResponse> {
    return await this.get(`/challenges/${challengeId}/leaderboard`, { requiresAuth: false });
  }

  /** One approved entrepreneur, public fields only (no email or phone). */
  async getImpactChallengeEntrepreneur(entrepreneurId: string): Promise<ApiResponse> {
    return await this.get(`/challenges/entrepreneurs/${entrepreneurId}`, { requiresAuth: false });
  }

  /** The member's tombola tickets this month: { used, remaining, max }. */
  async getImpactChallengeTicketAllowance(challengeId: string): Promise<ApiResponse> {
    return await this.get(`/challenges/${challengeId}/ticket-allowance`);
  }

  /**
   * A paid vote. `amount` is a multiple of the vote price (200 F); each vote also
   * gives one tombola ticket, and the server refuses more votes than the tickets
   * left this month. Returns { paymentSessionId, ... }: send the member to
   * generatePaymentUrl(paymentSessionId), same as subscriptions.
   */
  async voteImpactChallenge(challengeId: string, entrepreneurId: string, amount: number): Promise<ApiResponse> {
    return await this.post(`/challenges/${challengeId}/vote`, { body: { entrepreneurId, amount } });
  }

  /**
   * A paid support: counts as votes for the entrepreneur but gives no ticket.
   * For members who already have their tickets for the month.
   */
  async supportImpactChallenge(challengeId: string, body: {
    entrepreneurId: string;
    amount: number;
    supporterName?: string;
    supportMessage?: string;
    isAnonymous?: boolean;
  }): Promise<ApiResponse> {
    return await this.post(`/challenges/${challengeId}/support`, { body });
  }

  // ==================== SBC IMPACT CHALLENGE v2 (candidates) ====================
  // event-service, behind the gateway at /api/tickets/impact (server
  // docs/impact-challenge/PHASE1.md). Answers { success, data } or
  // { success: false, message, code?, details? }; messages are French.

  /** The live edition and its rules, or data: null. Public, cached 15 s by the server. */
  async impactCurrent(): Promise<ApiResponse> {
    return await this.get('/tickets/impact/public/current', { requiresAuth: false });
  }

  /** The member's space: { edition, candidacy, canApply, blocker }. */
  async impactMe(): Promise<ApiResponse> {
    return await this.get('/tickets/impact/me', { skipDeduplication: true });
  }

  /** Become a candidate: the whole profile + consent: true. Answers the Candidate. */
  async impactApply(profile: ImpactProfileInput & { consent: true }): Promise<ApiResponse> {
    return await this.post('/tickets/impact/me/candidacy', { body: profile });
  }

  /** Edit the profile (any fields). 409 PROFILE_LOCKED once the competition starts. */
  async impactUpdateCandidacy(profile: Partial<ImpactProfileInput>): Promise<ApiResponse> {
    return await this.patch('/tickets/impact/me/candidacy', { body: profile });
  }

  /** Recount the invitations now (once per 20 s, else 429). Answers the Candidate. */
  async impactRefreshCandidacy(): Promise<ApiResponse> {
    return await this.post('/tickets/impact/me/candidacy/refresh');
  }

  /** Leave the Challenge (before the competition). Answers the Candidate. */
  async impactWithdraw(): Promise<ApiResponse> {
    return await this.post('/tickets/impact/me/candidacy/withdraw');
  }

  // ----- Phase 2 (server docs/impact-challenge/PHASE2.md): board, contents, votes -----

  /** The competition's public board (published candidates, sorted for the stage), or data: null before it. */
  async impactBoard(): Promise<ApiResponse> {
    return await this.get('/tickets/impact/public/board', { requiresAuth: false, skipDeduplication: true });
  }

  /** One published candidate, with their accepted video and project. */
  async impactPublicCandidate(candidateId: string): Promise<ApiResponse> {
    return await this.get(`/tickets/impact/public/candidates/${encodeURIComponent(candidateId)}`, { requiresAuth: false, skipDeduplication: true });
  }

  /** The candidate's « Ma vision de SBC » video. Answers the Submission. */
  async impactSubmitVideo(body: { videoFileId: string; caption?: string }): Promise<ApiResponse> {
    return await this.post('/tickets/impact/me/submissions/video', { body });
  }

  /** The candidate's project presentation (8 headings, 20–2000 characters each). Answers the Submission. */
  async impactSubmitProject(body: ImpactProjectContent): Promise<ApiResponse> {
    return await this.post('/tickets/impact/me/submissions/project', { body });
  }

  /** The week-2 free vote (one per account and edition). Answers { candidateId, at }. */
  async impactFreeVote(candidateId: string): Promise<ApiResponse> {
    return await this.post('/tickets/impact/free-votes', { body: { candidateId } });
  }

  /**
   * Buys a pack of week-3 votes. `idempotencyKey` must be NEW for each click (the same key
   * returns the same purchase). Answers { transaction, sessionId }: Mobile Money → open
   * generatePaymentUrl(sessionId); balance → the transaction is already settled (or PENDING).
   */
  async impactBuyVotes(body: { candidateId: string; packIndex: number; method: ImpactPayMethod; idempotencyKey: string }): Promise<ApiResponse> {
    return await this.post('/tickets/impact/vote-purchases', { body });
  }

  /** The member's free vote and vote purchases in the live edition. */
  async impactMyVotes(): Promise<ApiResponse> {
    return await this.get('/tickets/impact/me/votes', { skipDeduplication: true });
  }

  // ----- Phase 3 (server docs/impact-challenge/PHASE3.md): live final, jury -----

  /** The live final screen (finalists, on stage, final vote, result once published), or data: null. */
  async impactFinal(): Promise<ApiResponse> {
    return await this.get('/tickets/impact/public/final', { requiresAuth: false, skipDeduplication: true });
  }

  /** The final public vote (1 per account and edition). Answers { candidateId, at }. */
  async impactFinalVote(candidateId: string): Promise<ApiResponse> {
    return await this.post('/tickets/impact/final-votes', { body: { candidateId } });
  }

  /** The juror's editions and finalists, with their own marks ([] when the member is no juror). */
  async impactJuryMe(): Promise<ApiResponse> {
    return await this.get('/tickets/impact/jury/me', { skipDeduplication: true });
  }

  /** Saves the juror's marks for one finalist; `authCode` when the server asks for it (AUTH_CODE_REQUIRED). */
  async impactJuryScore(
    editionId: string, candidateId: string,
    body: { scores: Record<string, number>; comment?: string; authCode?: string },
  ): Promise<ApiResponse> {
    return await this.put(`/tickets/impact/jury/editions/${encodeURIComponent(editionId)}/candidates/${encodeURIComponent(candidateId)}/score`, { body });
  }

  // ----- Phase 4 (server docs/impact-challenge/PHASE4.md): SBC Tombola (not the monthly tombola above) -----

  /** The current edition's tombola: prizes, rules, tickets, and the draw (revealed winners only), or data: null. */
  async impactTombola(): Promise<ApiResponse> {
    return await this.get('/tickets/impact/public/tombola', { requiresAuth: false, skipDeduplication: true });
  }

  /** Every draw done, newest first. */
  async impactTombolaHistory(): Promise<ApiResponse> {
    return await this.get('/tickets/impact/public/tombola/history', { requiresAuth: false });
  }

  /** What anyone needs to check a draw: seed, commitment, ticket segments, exclusions, method, winners. */
  async impactTombolaProof(drawId: string): Promise<ApiResponse> {
    return await this.get(`/tickets/impact/public/tombola/draws/${encodeURIComponent(drawId)}/proof`, { requiresAuth: false });
  }

  /** The member's tickets in the current edition (count, numbers, chance, revealed wins), or data: null. */
  async impactMyTombola(): Promise<ApiResponse> {
    return await this.get('/tickets/impact/me/tombola', { skipDeduplication: true });
  }

  // ----- Phase 5 (server docs/impact-challenge/PHASE5.md): « SBC Impact » showcase -----

  /** The pages on show and the archive: { active, archived }. Public, no member ids. */
  async impactShowcase(): Promise<ApiResponse> {
    return await this.get('/tickets/impact/public/showcase', { requiresAuth: false });
  }

  /** One page with its published news. */
  async impactShowcasePage(id: string): Promise<ApiResponse> {
    return await this.get(`/tickets/impact/public/showcase/${encodeURIComponent(id)}`, { requiresAuth: false });
  }

  /** The finalist's own pages, with every news they proposed and its review. */
  async impactMyShowcase(): Promise<ApiResponse> {
    return await this.get('/tickets/impact/me/showcase', { skipDeduplication: true });
  }

  /** A finalist proposes news of their project (validated by SBC before publication). */
  async impactProposeShowcaseUpdate(
    showcaseId: string,
    body: { kind?: ImpactShowcaseKind; title: string; body: string; imageFileId?: string; link?: string },
  ): Promise<ApiResponse> {
    return await this.post(`/tickets/impact/me/showcase/${encodeURIComponent(showcaseId)}/updates`, { body });
  }

  /** One of the member's vote purchases (to follow a PENDING balance payment). */
  async impactMyPurchase(purchaseId: string): Promise<ApiResponse> {
    return await this.get(`/tickets/impact/me/vote-purchases/${encodeURIComponent(purchaseId)}`, { skipDeduplication: true });
  }

  // ==================== ADVERTISING ====================

  /**
   * Get advertising packs
   */
  async getAdvertisingPacks(): Promise<ApiResponse> {
    return await this.get('/advertising/packs', { requiresAuth: false });
  }

  /**
   * Get ads for display
   */
  async getAdsForDisplay(): Promise<ApiResponse> {
    return await this.get('/advertising/ads/display', { requiresAuth: false });
  }

  /**
   * Create advertisement
   */
  async createAdvertisement(adData: Record<string, any>): Promise<ApiResponse> {
    return await this.post('/advertising/ads', { body: adData });
  }

  /**
   * Get my advertisements
   */
  async getMyAdvertisements(): Promise<ApiResponse> {
    return await this.get('/advertising/ads/me');
  }

  /**
   * Get advertisement by ID
   */
  async getAdvertisementById(advertisementId: string): Promise<ApiResponse> {
    return await this.get(`/advertising/ads/${advertisementId}`);
  }

  /**
   * Update advertisement
   */
  async updateAdvertisement(advertisementId: string, updates: Record<string, any>): Promise<ApiResponse> {
    return await this.put(`/advertising/ads/${advertisementId}`, { body: updates });
  }

  // ==================== SUPPORT (« Aide », support-service /api/support/me/*) ====================
  // Member side of SBC Support. Every route is scoped to the signed-in member
  // by the server; none needs a subscription (a member whose account is not
  // activated must reach them). Shapes: src/pages/help/support.ts.

  /** Published help-centre categories. */
  async supportKbCategories(): Promise<ApiResponse> {
    return await this.get('/support/me/kb/categories');
  }

  /** Full-text search over published articles. */
  async supportKbSearch(q: string): Promise<ApiResponse> {
    return await this.get('/support/me/kb/search', { queryParameters: { q } });
  }

  /** One published article. */
  async supportKbArticle(slug: string): Promise<ApiResponse> {
    return await this.get(`/support/me/kb/articles/${encodeURIComponent(slug)}`);
  }

  /** The guided-paths tree (FAQ flows). */
  async supportGuides(): Promise<ApiResponse> {
    return await this.get('/support/me/guides');
  }

  /**
   * Asks the assistant. `level: 'ai'` is sent when the member said the first
   * (FAQ) answer did not help, so the server may answer with the AI.
   */
  async supportAsk(question: string, conversationId?: string, level?: 'ai'): Promise<ApiResponse> {
    return await this.post('/support/me/assistant/ask', {
      body: { question, ...(conversationId ? { conversationId } : {}), ...(level ? { level } : {}) },
    });
  }

  /** Hands the conversation to a human: creates a ticket with it attached. */
  async supportEscalate(conversationId: string, category: string): Promise<ApiResponse> {
    return await this.post(`/support/me/assistant/${encodeURIComponent(conversationId)}/escalate`, { body: { category, replay: currentReplay() } });
  }

  /** Listen-only LiveKit token for live request updates ({ enabled: false } when the server has no LiveKit). */
  async supportRealtimeToken(): Promise<ApiResponse> {
    return await this.get('/support/me/realtime/token', { skipDeduplication: true });
  }

  /** Live assistance: did a support agent open assistance for me from the desk? ({ allowed, agentName }) */
  async supportAssistGrant(agentEmail: string): Promise<ApiResponse> {
    return await this.get(`/support/me/assist/grant?agent=${encodeURIComponent(agentEmail)}`, { skipDeduplication: true });
  }

  async supportTickets(): Promise<ApiResponse> {
    return await this.get('/support/me/tickets', { skipDeduplication: true });
  }

  /** Sends the current session replay with the request, so the agent can see what happened (services/sessionReplay). */
  async supportCreateTicket(ticket: { category: string; subject: string; message: string; attachmentIds: string[]; contact?: SupportContact }): Promise<ApiResponse> {
    return await this.post('/support/me/tickets', { body: { ...ticket, replay: currentReplay() } });
  }

  /** « Signaler un problème » without an account (support-service /public/tickets): answers `{ number }` only. */
  async supportPublicTicket(report: { category: string; subject: string; message: string; contact: SupportContact; website?: string }): Promise<ApiResponse> {
    return await this.post('/support/public/tickets', { body: report, requiresAuth: false });
  }

  async supportTicket(id: string): Promise<ApiResponse> {
    return await this.get(`/support/me/tickets/${encodeURIComponent(id)}`, { skipDeduplication: true });
  }

  async supportReply(id: string, reply: { message: string; attachmentIds: string[] }): Promise<ApiResponse> {
    return await this.post(`/support/me/tickets/${encodeURIComponent(id)}/messages`, { body: reply });
  }

  async supportCloseTicket(id: string): Promise<ApiResponse> {
    return await this.post(`/support/me/tickets/${encodeURIComponent(id)}/close`);
  }

  /** One image or PDF (≤ 10 MB, checked again by the server) → `{ id }`. */
  async supportUploadAttachment(file: File): Promise<ApiResponse> {
    return await this.uploadFiles({ endpoint: '/support/me/attachments', files: [file], fieldName: 'file' });
  }

  /** The member's recent payments and subscription state. */
  async supportActivationStatus(): Promise<ApiResponse> {
    return await this.get('/support/me/activation/status', { skipDeduplication: true });
  }

  /** Asks the payment provider again about one payment (by session id or by reference). */
  async supportActivationCheck(target: { sessionId?: string; reference?: string; moneyDebited?: boolean }): Promise<ApiResponse> {
    return await this.post('/support/me/activation/check', { body: target });
  }

  /**
   * KYC level 3: recto (+ verso) of the ID and a selfie, sent to support (stored encrypted on the
   * secondary server, deleted 30 days after the agent's decision). `ticketId`: the member's open request.
   */
  async supportIdentitySubmit(input: { purpose: string; ticketId?: string; images: Record<string, Blob> }): Promise<ApiResponse> {
    return await this.uploadFiles({
      endpoint: '/support/me/identity-verifications', files: [], fieldName: 'file', namedFiles: input.images,
      fields: { purpose: input.purpose, ...(input.ticketId ? { ticketId: input.ticketId } : {}) },
    });
  }

  async supportIdentityLatest(): Promise<ApiResponse> {
    return await this.get('/support/me/identity-verifications/latest', { skipDeduplication: true });
  }

  async supportWithdrawals(): Promise<ApiResponse> {
    return await this.get('/support/me/withdrawals');
  }

  async supportWithdrawal(id: string): Promise<ApiResponse> {
    return await this.get(`/support/me/withdrawals/${encodeURIComponent(id)}`);
  }

  // ==================== FILE MANAGEMENT ====================

  /**
   * Generate settings file URL
   */
  generateSettingsFileUrl(fileId: string): string {
    return `${MEDIA_BASE_URL}/${fileId}`;
  }

  /**
   * A resized copy of an image, for anywhere it is drawn small.
   *
   * Avatars are stored at full size — 1.8 MB is typical — and a conversation
   * list or status bar pulls a dozen of them at 56 px. Routed through our own
   * origin (not the bucket) so the resized copy is cached by Cloudflare and
   * repeat views cost nothing. Falls back to whatever it was given when the URL
   * is not one of ours.
   */
  generateThumbnailUrl(fileIdOrUrl: string | undefined | null, width = 96): string {
    if (!fileIdOrUrl) return '';
    const prefix = PUBLIC_FILE_PREFIXES.find(p => fileIdOrUrl.startsWith(p));
    const fileId = prefix ? fileIdOrUrl.slice(prefix.length) : fileIdOrUrl;
    // Signed/private URLs and anything external cannot be resized by that route.
    if (/^https?:\/\//.test(fileId)) return fileIdOrUrl;
    return `${this.baseUrl}/settings/files/${encodeURIComponent(fileId)}?w=${width}`;
  }

  /**
   * Same-origin URL for a stored file, for when the bytes are needed rather than
   * just displayed.
   *
   * The CDN sends no Access-Control-Allow-Origin, so fetch(), canvas and the Web
   * Share API are all blocked against generateSettingsFileUrl — the share sheet
   * could never attach the creative. This routes through settings-service, which
   * pipes the file back from our own origin.
   *
   * Prefer generateThumbnailUrl anywhere an image is drawn smaller than it was
   * uploaded: the originals are large (avatars ~1.8 MB) and were most of the
   * 636 GiB of download in August 2026.
   */
  generateStreamedFileUrl(fileId: string, opts: { download?: boolean } = {}): string {
    const param = opts.download ? 'download=1' : 'stream=1';
    return `${this.baseUrl}/settings/files/${encodeURIComponent(fileId)}?${param}`;
  }

  // ==================== CURRENCY CONVERSION & USD BALANCE MANAGEMENT ====================

  /**
   * Convert USD to FCFA using public user endpoint
   * Rate: 1 USD = 500 XAF (better rate for users)
   * Requires user authentication
   */
  async convertUsdToXaf(usdAmount: number): Promise<ApiResponse> {
    return await this.post('/users/convert-usd-to-xaf', {
      body: { usdAmount }
    });
  }

  /**
   * Convert FCFA to USD using public user endpoint
   * Rate: 660 XAF = 1 USD (less favorable to discourage conversions)
   * Requires user authentication
   */
  async convertXafToUsd(xafAmount: number): Promise<ApiResponse> {
    return await this.post('/users/convert-xaf-to-usd', {
      body: { xafAmount }
    });
  }

  /**
   * Get conversion preview with corrected fixed rates
   * USD to XAF: 1 USD = 500 XAF (better rate for users)
   * XAF to USD: 660 XAF = 1 USD (less favorable to discourage conversions)
   */
  async getConversionPreview(amount: number, fromCurrency: 'USD' | 'XAF', toCurrency: 'USD' | 'XAF'): Promise<{ convertedAmount: number; rate: number }> {
    const USD_TO_XAF_RATE = 500; // 1 USD = 500 XAF (favorable for users)
    const XAF_TO_USD_RATE = 660; // 660 XAF = 1 USD (less favorable)
    
    let convertedAmount: number;
    let rate: number;
    
    if (fromCurrency === 'USD' && toCurrency === 'XAF') {
      convertedAmount = Math.round(amount * USD_TO_XAF_RATE);
      rate = USD_TO_XAF_RATE;
    } else if (fromCurrency === 'XAF' && toCurrency === 'USD') {
      convertedAmount = Math.round((amount / XAF_TO_USD_RATE) * 100) / 100; // Round to 2 decimals
      rate = 1 / XAF_TO_USD_RATE;
    } else {
      throw new Error('Invalid currency pair');
    }
    
    return { convertedAmount, rate };
  }

  /**
   * Convert currency between user's FCFA and USD balances
   * This performs actual balance conversion using the correct internal endpoints
   */
  async convertUserBalance(amount: number, fromCurrency: 'FCFA' | 'USD', toCurrency: 'FCFA' | 'USD'): Promise<ApiResponse> {
    if (fromCurrency === 'USD' && toCurrency === 'FCFA') {
      return await this.convertUsdToXaf(amount);
    } else if (fromCurrency === 'FCFA' && toCurrency === 'USD') {
      return await this.convertXafToUsd(amount);
    } else {
      throw new Error('Invalid currency conversion pair');
    }
  }

  /**
   * Update user's USD balance (internal operation)
   * Positive amount to add, negative to subtract
   */
  async updateUsdBalance(amount: number): Promise<ApiResponse> {
    return await this.post('/users/me/usd-balance', {
      body: { amount }
    });
  }

  /**
   * Get user's current USD balance
   */
  async getUsdBalance(): Promise<ApiResponse> {
    return await this.get('/users/me/usd-balance');
  }

  /**
   * Legacy method for compatibility - deprecated
   */
  async convertCurrency(amount: number, fromCurrency: string, toCurrency: string): Promise<ApiResponse> {
    const fromCurr = fromCurrency === 'XAF' ? 'FCFA' : 'USD';
    const toCurr = toCurrency === 'XAF' ? 'FCFA' : 'USD';
    return await this.convertUserBalance(amount, fromCurr as 'FCFA' | 'USD', toCurr as 'FCFA' | 'USD');
  }

  // ==================== CRYPTO WALLET MANAGEMENT ====================

  /**
   * Get user's crypto wallet information
   */
  async getCryptoWallet(): Promise<ApiResponse> {
    return await this.get('/users/crypto/wallet');
  }

  /**
   * Sets or changes the wallet that receives crypto withdrawals: password +
   * authenticator code (or a backup code), like changeMomo.
   */
  async changeCryptoWallet(cryptoWalletCurrency: string, cryptoWalletAddress: string, password: string, code: string): Promise<ApiResponse> {
    return await this.post('/users/crypto/wallet/change', {
      body: { cryptoWalletCurrency, cryptoWalletAddress, password, code }
    });
  }

  /** Authenticator app status: { enabled, enrolledAt, backupCodesRemaining, lockedUntil }. */
  async getAuthenticatorStatus(): Promise<ApiResponse> {
    return await this.get('/users/me/authenticator');
  }

  /** Setup step 1: the account password → a code to the account's e-mail (no password: resend). */
  async requestAuthenticatorSetup(password?: string): Promise<ApiResponse> {
    return await this.post('/users/me/authenticator/setup/request', { body: password ? { password } : {} });
  }

  /** Setup step 2: the code received → { qrDataUrl, secret, otpauthUrl }. */
  async startAuthenticatorSetup(code: string): Promise<ApiResponse> {
    return await this.post('/users/me/authenticator/setup/start', { body: { code } });
  }

  /** Setup step 3: the first code shown by the app → { backupCodes } (shown once). */
  async confirmAuthenticatorSetup(code: string): Promise<ApiResponse> {
    return await this.post('/users/me/authenticator/setup/confirm', { body: { code } });
  }

  /**
   * @deprecated The server now only accepts the wallet already saved here
   * (409 CRYPTO_CHANGE_NEEDS_CODE otherwise): use requestCryptoWalletChange /
   * confirmCryptoWalletChange (CryptoWalletChangeSheet).
   */
  async updateCryptoWallet(walletData: {
    cryptoWalletAddress: string;
    cryptoWalletCurrency: string;
  }): Promise<ApiResponse> {
    return await this.put('/users/crypto/wallet', {
      body: walletData
    });
  }

  /**
   * Check crypto withdrawal limits (updated to include currency)
   */
  async checkCryptoWithdrawalLimitsV2(amount: number, currency: string): Promise<ApiResponse> {
    return await this.post('/users/crypto/check-limits', {
      body: { amount, currency }
    });
  }

  // ==================== CRYPTO WITHDRAWAL FUNCTIONALITY ====================

  /**
   * Check crypto withdrawal limits (legacy version)
   * @deprecated Use checkCryptoWithdrawalLimitsV2 instead
   * Minimum: $15 USD, Maximum: 3 successful withdrawals per 24 hours (all types)
   */
  async checkCryptoWithdrawalLimits(usdAmount: number): Promise<ApiResponse> {
    return await this.post('/users/crypto/check-limits', {
      body: { usdAmount }
    });
  }

  /**
   * Get supported cryptocurrencies for withdrawal
   */
  async getSupportedCryptocurrencies(): Promise<ApiResponse> {
    return await this.get('/payments/crypto/currencies');
  }

  /**
   * Get crypto payout estimate
   */
  async getCryptoPayoutEstimate(amount: number, currency: string): Promise<ApiResponse> {
    return await this.get('/payments/crypto/estimate', {
      queryParameters: { amount: amount.toString(), currency }
    });
  }

  /**
   * Request crypto payout
   * Uses user authentication, no userId needed in request body
   */
  async requestCryptoPayout(payoutData: {
    amount: number;
    cryptoCurrency: string;
    cryptoAddress: string;
    description?: string;
  }): Promise<ApiResponse> {
    return await this.post('/payments/crypto/payout', {
      body: payoutData
    });
  }

  /**
   * Test NOWPayments connection (for debugging)
   */
  async testCryptoConnection(): Promise<ApiResponse> {
    return await this.get('/payments/crypto/debug');
  }

  /**
   * Check withdrawal limits
   */
  async checkWithdrawalLimits(amount: number): Promise<ApiResponse> {
    return await this.post('/users/withdrawal-limits/check', {
      body: { amount }
    });
  }

  /**
   * Convert to XAF (Payment Service)
   */
  async convertToXAF(amount: number, fromCurrency: string): Promise<ApiResponse> {
    return await this.post('/payments/convertxfa', {
      body: { amount, fromCurrency },
      requiresAuth: false
    });
  }

  /**
   * Convert currency (Payment Service)
   */
  async convertCurrencyPayment(amount: number, fromCurrency: string, toCurrency: string): Promise<ApiResponse> {
    return await this.post('/payments/convertcurrency', {
      body: { amount, fromCurrency, toCurrency },
      requiresAuth: false
    });
  }

  // ==================== PARTNER RELATED ====================

  /**
   * Get partner details
   */
  async getPartnerDetails(): Promise<ApiResponse> {
    return await this.get('/partners/me');
  }

  /**
   * Get partner transactions
   */
  async getPartnerTransactions(filters?: Record<string, any>): Promise<ApiResponse> {
    return await this.get('/partners/me/transactions', {
      queryParameters: filters
    });
  }

  // ==================== AFFILIATION & REFERRALS ====================

  /**
   * Get affiliation details
   */
  async getAffiliationDetails(): Promise<ApiResponse> {
    return await this.get('/users/affiliation/me');
  }

  /**
   * Check if a user exists by email or phone number.
   */
  async checkUserExistence(data: { email?: string; phoneNumber?: string }): Promise<ApiResponse> {
    return await this.post('/users/check-existence', {
      body: data,
      requiresAuth: false
    });
  }

  /**
   * Fetches the list of available formations.
   */
  async getFormations(): Promise<ApiResponse> {
    return this.get('/settings/formations');
  }

  // ==================== TRANSACTION RECOVERY SYSTEM ====================

  /**
   * Check for recoverable transactions during failed login
   * @param identifier - email or phone number
   */
  async checkRecoveryLogin(identifier: string): Promise<ApiResponse> {
    const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier);
    const isPhone = /^\+?[\d\s-()]+$/.test(identifier) && identifier.replace(/\D/g, '').length >= 8;
    
    const body: { email?: string; phoneNumber?: string } = {};
    
    if (isEmail) {
      body.email = identifier;
    } else if (isPhone) {
      body.phoneNumber = identifier;
    } else {
      // Default to email for backward compatibility
      body.email = identifier;
    }

    return await this.post('/recovery/check-login', {
      body,
      requiresAuth: false
    });
  }

  /**
   * Check for pending recoveries during registration
   * @param email - user email
   * @param phoneNumber - user phone number (optional)
   */
  async checkRecoveryRegistration(email: string, phoneNumber?: string): Promise<ApiResponse> {
    const body: { email?: string; phoneNumber?: string } = {};

    if (email) body.email = email;
    if (phoneNumber) body.phoneNumber = phoneNumber;

    return await this.post('/recovery/check-registration', {
      body,
      requiresAuth: false
    });
  }

  /**
   * Handle 409 Conflict error from recovery registration endpoint
   * @param errorResponse - The API response containing conflict details
   * @returns Parsed conflict error information
   */
  parseConflictError(errorResponse: ApiResponse): { errorType: string; conflictType: string; canProceedWithRegistration: boolean; message: string } | null {
    if (errorResponse.statusCode === 409 && errorResponse.body) {
      const errorData = errorResponse.body;

      // Handle the specific error structure mentioned in the task
      if (errorData.errorType === 'USER_ALREADY_EXISTS') {
        const result = {
          errorType: errorData.errorType,
          conflictType: errorData.conflictType || 'UNKNOWN',
          canProceedWithRegistration: errorData.canProceedWithRegistration ?? false,
          message: this.getConflictErrorMessage(errorData.conflictType || 'UNKNOWN')
        };
        return result;
      }
    }
    return null;
  }

  /**
   * Get user-friendly error message based on conflict type
   * @param conflictType - The type of conflict (e.g., 'PHONE_TAKEN')
   * @returns Localized error message
   */
  private getConflictErrorMessage(conflictType: string): string {
    const messages: Record<string, string> = {
      'PHONE_TAKEN': 'Ce numéro de téléphone est déjà associé à un compte existant.',
      'EMAIL_TAKEN': 'Cette adresse email est déjà utilisée par un autre compte.',
      'BOTH_TAKEN': 'L\'email et le numéro de téléphone sont déjà associés à un compte existant.',
      'ACCOUNT_EXISTS': 'Un compte avec ces informations existe déjà.',
      'UNKNOWN': 'Un conflit a été détecté lors de la vérification. Veuillez réessayer.'
    };

    return messages[conflictType] || messages['UNKNOWN'];
  }

  /**
   * Get recovery completion notification
   * @param email - user email
   * @param phoneNumber - user phone number (optional)
   */
  async getRecoveryNotification(email: string, phoneNumber?: string): Promise<ApiResponse> {
    const body: { email?: string; phoneNumber?: string } = {};

    if (email) body.email = email;
    if (phoneNumber) body.phoneNumber = phoneNumber;

    return await this.post('/recovery/notification', {
      body,
      requiresAuth: false
    });
  }

  // ==================== RELANCE (Email Campaign Follow-up) ====================

  // ===== Credit packs & balance (replaces monthly subscription) =====

  /** The bell: notifications, newest first. GET /api/notifications/inbox */
  async inboxList(before?: string): Promise<ApiResponse> {
    return await this.get('/notifications/inbox', { queryParameters: before ? { before } : {} });
  }

  /** The number on the bell. GET /api/notifications/inbox/unread-count */
  async inboxUnreadCount(): Promise<ApiResponse> {
    return await this.get('/notifications/inbox/unread-count');
  }

  /** Mark some ({ ids }) or all ({ all: true }) read. POST /api/notifications/inbox/read */
  async inboxMarkRead(target: { ids: string[] } | { all: true }): Promise<ApiResponse> {
    return await this.post('/notifications/inbox/read', { body: target });
  }

  /** Clear the whole list. DELETE /api/notifications/inbox */
  async inboxClear(): Promise<ApiResponse> {
    return await this.delete('/notifications/inbox');
  }

  /** Remove one notification. DELETE /api/notifications/inbox/:id */
  async inboxDelete(id: string): Promise<ApiResponse> {
    return await this.delete(`/notifications/inbox/${id}`);
  }

  /** The admin announcement to show this member as a popup, or null. GET /api/notifications/announcements/popup */
  async announcementPopup(): Promise<ApiResponse> {
    return await this.get('/notifications/announcements/popup');
  }

  /** The member closed (or opened) the popup: it does not come back. POST /api/notifications/announcements/:id/seen */
  async announcementSeen(id: string, opened: boolean): Promise<ApiResponse> {
    return await this.post(`/notifications/announcements/${id}/seen`, { body: { opened } });
  }

  /** Web push: the server's VAPID public key (null = push off). GET /api/notifications/push/public-key */
  async pushGetPublicKey(): Promise<ApiResponse> {
    return await this.get('/notifications/push/public-key');
  }

  /** Web push: save this browser's subscription. POST /api/notifications/push/subscribe */
  async pushSubscribe(subscription: PushSubscriptionJSON): Promise<ApiResponse> {
    return await this.post('/notifications/push/subscribe', { body: { subscription } });
  }

  /** Web push: every kind of alert, on or off for this user. GET /api/notifications/push/preferences */
  async pushGetPreferences(): Promise<ApiResponse> {
    return await this.get('/notifications/push/preferences');
  }

  /** Web push: the kinds this user turned off. PUT /api/notifications/push/preferences */
  async pushSetPreferences(disabled: string[]): Promise<ApiResponse> {
    return await this.put('/notifications/push/preferences', { body: { disabled } });
  }

  /** Web push: forget this browser. POST /api/notifications/push/unsubscribe */
  async pushUnsubscribe(endpoint: string): Promise<ApiResponse> {
    return await this.post('/notifications/push/unsubscribe', { body: { endpoint } });
  }

  /**
   * Relanced filleuls who paid, and the commissions that earned
   * GET /api/relance/earnings
   */
  async relanceGetEarnings(): Promise<ApiResponse> {
    return await this.get('/relance/earnings');
  }

  /**
   * The 7 SBC relance messages, read-only
   * GET /api/relance/default-messages
   */
  async relanceGetDefaultMessages(): Promise<ApiResponse> {
    return await this.get('/relance/default-messages');
  }

  /**
   * List all available credit packs (email + SMS)
   * GET /api/relance/packs
   */
  async relanceGetPacks(): Promise<ApiResponse> {
    return await this.get('/relance/packs');
  }

  /**
   * Get current user's email & SMS credit balance
   * GET /api/relance/balance
   */
  async relanceGetBalance(): Promise<ApiResponse> {
    return await this.get('/relance/balance');
  }

  /**
   * Purchase a credit pack — POST /api/relance/packs/purchase
   *
   * By Mobile Money (default): returns checkoutUrl to redirect the user to.
   * With `useBalance`: the SBC balance pays the full price and the pack is
   * credited at once (no checkoutUrl). `requestId` makes a repeated tap the same
   * purchase, so send one per choice the member makes.
   */
  async relancePurchasePack(packId: string, opts: { useBalance?: boolean; requestId?: string } = {}): Promise<ApiResponse> {
    const body: Record<string, unknown> = { packId };
    if (opts.useBalance) {
      body.useBalance = true;
      if (opts.requestId) body.requestId = opts.requestId;
    }
    return await this.post('/relance/packs/purchase', { body });
  }

  // ===== SMS day-by-day link templates =====

  /**
   * Get current SMS templates (read-only) so the user knows which message
   * each link goes with.
   * GET /api/relance/sms-templates
   */
  async relanceGetSmsTemplates(): Promise<ApiResponse> {
    return await this.get('/relance/sms-templates');
  }

  /**
   * Get user's per-day SMS template links
   * GET /api/relance/sms-links
   */
  async relanceGetSmsLinks(): Promise<ApiResponse> {
    return await this.get('/relance/sms-links');
  }

  /**
   * Update SMS link templates
   * PUT /api/relance/sms-links
   */
  async relanceUpdateSmsLinks(links: Array<{
    type: 'auto' | 'manual';
    dayNumber: number;
    link: string;
  }>): Promise<ApiResponse> {
    return await this.put('/relance/sms-links', { body: { links } });
  }

  // ===== Status & Settings =====

  /**
   * Get Relance status - Check relance configuration and active targets count
   * GET /api/relance/status
   */
  async relanceGetStatus(): Promise<ApiResponse> {
    return await this.get('/relance/status');
  }

  /**
   * Update relance settings (enabled, enrollment/sending paused)
   * PUT /api/relance/settings
   */
  async relanceUpdateSettings(settings: {
    enabled?: boolean;
    enrollmentPaused?: boolean;
    sendingPaused?: boolean;
    sendingPausedEmail?: boolean;
    sendingPausedSms?: boolean;
    /** SMS relance on/off (Cameroon only; refused elsewhere). */
    smsEnabled?: boolean;
  }): Promise<ApiResponse> {
    return await this.put('/relance/settings', { body: settings });
  }

  /**
   * The SMS texts relance sends, read-only
   * GET /api/relance/sms-messages
   */
  async relanceGetSmsMessages(): Promise<ApiResponse> {
    return await this.get('/relance/sms-messages');
  }

  /**
   * Update relance configuration
   * PATCH /api/relance/config
   */
  async relanceUpdateConfig(config: {
    enabled?: boolean;
  }): Promise<ApiResponse> {
    return await this.patch('/relance/config', { body: config });
  }

  // ===== Targets =====

  /**
   * Get Relance targets - Get user's active referrals in the relance loop
   * GET /api/relance/targets
   */
  async relanceGetTargets(params?: {
    page?: number;
    limit?: number;
    status?: string;
  }): Promise<ApiResponse> {
    return await this.get('/relance/targets', { queryParameters: params });
  }

  // ===== Campaign Management =====

  /**
   * Get all user's campaigns
   * GET /api/relance/campaigns
   */
  /**
   * The campaign to suggest: unpaid filleuls of the last 30 days, else the
   * busiest month of the past year; null when there is nothing to suggest.
   * GET /api/relance/campaigns/suggestion
   */
  async relanceGetCampaignSuggestion(): Promise<ApiResponse> {
    return await this.get('/relance/campaigns/suggestion');
  }

  async relanceGetCampaigns(params?: {
    status?: string;
    page?: number;
    limit?: number;
  }): Promise<ApiResponse> {
    return await this.get('/relance/campaigns', { queryParameters: params });
  }

  /**
   * Create a new campaign
   * POST /api/relance/campaigns
   */
  async relanceCreateCampaign(campaignData: {
    name: string;
    type?: 'default' | 'filtered';
    channel?: 'email' | 'sms' | 'both';
    targetFilter: {
      countries?: string[];
      registrationDateFrom?: string;
      registrationDateTo?: string;
      gender?: string;
      professions?: string[];
      minAge?: number;
      maxAge?: number;
      excludeCurrentTargets?: boolean;
      subscriptionStatus?: 'subscribed' | 'non-subscribed' | 'all';
    };
    customMessages?: Array<{
      dayNumber: number;
      subject?: string;
      messageTemplate: {
        fr: string;
        en: string;
      };
      mediaUrls?: Array<{
        url: string;
        type: 'image' | 'video' | 'pdf';
      }>;
      buttons?: Array<{
        label: string;
        url: string;
        color?: string;
      }>;
    }>;
    contactBatch?: { offset: number; limit: number };
    scheduledStartDate?: string;
  }): Promise<ApiResponse> {
    return await this.post('/relance/campaigns', { body: campaignData });
  }

  /**
   * Get campaign details by ID
   * GET /api/relance/campaigns/:id
   */
  async relanceGetCampaign(campaignId: string): Promise<ApiResponse> {
    return await this.get(`/relance/campaigns/${campaignId}`);
  }

  /**
   * Get campaign targets
   * GET /api/relance/campaigns/:id/targets
   */
  async relanceGetCampaignTargets(campaignId: string, params?: {
    page?: number;
    limit?: number;
  }): Promise<ApiResponse> {
    return await this.get(`/relance/campaigns/${campaignId}/targets`, {
      queryParameters: params
    });
  }

  /**
   * Start a draft campaign
   * POST /api/relance/campaigns/:id/start
   */
  async relanceStartCampaign(campaignId: string): Promise<ApiResponse> {
    return await this.post(`/relance/campaigns/${campaignId}/start`, { body: {} });
  }

  /**
   * Pause an active campaign
   * POST /api/relance/campaigns/:id/pause
   */
  async relancePauseCampaign(campaignId: string): Promise<ApiResponse> {
    return await this.post(`/relance/campaigns/${campaignId}/pause`, { body: {} });
  }

  /**
   * Resume a paused campaign
   * POST /api/relance/campaigns/:id/resume
   */
  async relanceResumeCampaign(campaignId: string): Promise<ApiResponse> {
    return await this.post(`/relance/campaigns/${campaignId}/resume`, { body: {} });
  }

  /**
   * Cancel a campaign
   * POST /api/relance/campaigns/:id/cancel
   */
  async relanceCancelCampaign(campaignId: string, reason?: string): Promise<ApiResponse> {
    return await this.post(`/relance/campaigns/${campaignId}/cancel`, {
      body: reason ? { reason } : {}
    });
  }

  /**
   * Delete a draft campaign
   * DELETE /api/relance/campaigns/:id
   */
  async relanceDeleteCampaign(campaignId: string): Promise<ApiResponse> {
    return await this.delete(`/relance/campaigns/${campaignId}`);
  }

  /**
   * Preview filter results before creating campaign
   * POST /api/relance/campaigns/preview
   */
  async relancePreviewFilters(targetFilter: {
    countries?: string[];
    registrationDateFrom?: string;
    registrationDateTo?: string;
    gender?: string;
    professions?: string[];
    minAge?: number;
    maxAge?: number;
    excludeCurrentTargets?: boolean;
    subscriptionStatus?: 'subscribed' | 'non-subscribed' | 'all';
  }): Promise<ApiResponse> {
    return await this.post('/relance/campaigns/preview', { body: { targetFilter } });
  }

  /**
   * Get default relance statistics
   * GET /api/relance/campaigns/default/stats
   */
  async relanceGetDefaultStats(): Promise<ApiResponse> {
    return await this.get('/relance/campaigns/default/stats');
  }

  /**
   * Get default relance targets
   * GET /api/relance/campaigns/default/targets
   */
  async relanceGetDefaultTargets(params?: {
    page?: number;
    limit?: number;
    status?: 'active' | 'completed';
  }): Promise<ApiResponse> {
    return await this.get('/relance/campaigns/default/targets', {
      queryParameters: params
    });
  }

  /**
   * Get recent messages sent across all relances/campaigns
   * GET /api/relance/messages/recent
   */
  async relanceGetRecentMessages(limit?: number): Promise<ApiResponse> {
    return await this.get('/relance/messages/recent', {
      queryParameters: limit ? { limit } : undefined
    });
  }

  /**
   * Get detailed campaign statistics
   * GET /api/relance/campaigns/:id/stats
   */
  async relanceGetCampaignStats(campaignId: string): Promise<ApiResponse> {
    // The user route: the admin one refuses non-admins (since 2026-09-30).
    return await this.get(`/relance/campaigns/${campaignId}/stats`);
  }

  /**
   * Get recent messages for a specific campaign
   * GET /api/relance/campaigns/:id/messages/recent
   */
  async relanceGetCampaignMessages(campaignId: string, limit?: number): Promise<ApiResponse> {
    return await this.get(`/relance/campaigns/${campaignId}/messages/recent`, {
      queryParameters: limit ? { limit } : undefined
    });
  }

  /**
   * Preview an email template with sample data
   * POST /api/relance/campaigns/message-preview
   */
  async relancePreviewMessage(data: {
    dayNumber: number;
    subject?: string;
    messageTemplate: { fr: string; en: string };
    mediaUrls?: Array<{ url: string; type: string }>;
    buttons?: Array<{ label: string; url: string; color?: string }>;
    recipientName?: string;
    referrerName?: string;
    /** false: no "JOUR X SUR 7" badge (own messages to filleuls who have paid). */
    showProgress?: boolean;
  }): Promise<ApiResponse> {
    // Signed-in users preview here; /relance/admin/messages/preview is admins only.
    return await this.post('/relance/campaigns/message-preview', { body: data });
  }

  // ==================== SSO (Login with SBC) ====================

  /**
   * Grant an authorization code to a third-party app the user just consented to.
   * Used by the /sso/authorize consent screen.
   *
   * POST /api/sso/grant-code
   * Body: { client_id, redirect_uri, scopes }
   * Returns: { success, data: { code, expiresAt, grantedScopes } }
   *
   * 400 -> backend rejected the client_id / redirect_uri / scopes
   * 401 -> session expired (handled by the standard ApiService 401 path)
   */
  async ssoGrantCode(payload: {
    client_id: string;
    redirect_uri: string;
    scopes: string[];
  }): Promise<ApiResponse> {
    return await this.post('/sso/grant-code', { body: payload });
  }

  // ==================== ACTIVATION BALANCE ====================

  /**
   * Get activation balance summary
   * Returns: activationBalance, totalSponsored, sponsoredCount
   */
  async getActivationBalance(): Promise<ApiResponse> {
    return await this.get('/activation-balance');
  }

  /**
   * Get activation pricing information
   * Returns: pricing (CLASSIQUE, CIBLE, UPGRADE, WINNER, WINNER_FROM_CLASSIQUE, WINNER_FROM_CIBLE), minimumTransfers
   */
  async getActivationPricing(): Promise<ApiResponse> {
    return await this.get('/activation-balance/pricing');
  }

  /**
   * Transfer from main balance to activation balance
   */
  async transferToActivationBalance(amount: number): Promise<ApiResponse> {
    return await this.post('/activation-balance/transfer', {
      body: { amount }
    });
  }

  /**
   * P2P transfer of activation balance to another user
   */
  async transferActivationBalanceToUser(recipientId: string, amount: number): Promise<ApiResponse> {
    return await this.post('/activation-balance/transfer-to-user', {
      body: { recipientId, amount }
    });
  }

  /**
   * Get referrals available for activation/sponsorship
   * Uses /users/get-refered-users which supports search by name
   * @param filter - "all" | "activatable" | "upgradable"
   * @param page - Page number (default 1)
   * @param limit - Items per page (default 20)
   * @param search - Optional search query for name
   * @param referralType - "direct" | "indirect" to filter by relationship type
   */
  async getActivationReferrals(filter: 'all' | 'activatable' | 'upgradable' = 'all', page: number = 1, limit: number = 20, search?: string, referralType?: 'direct' | 'indirect'): Promise<ApiResponse> {
    // Build params object matching MesFilleuls.tsx pattern
    const params: Record<string, string | number> = {
      type: referralType || 'direct', // Default to direct referrals, can be 'direct' or 'indirect'
      page,
      limit,
    };

    // Map filter to subType parameter
    // activatable = users without subscription (subType=none)
    // upgradable = users whose pack can still go up: Classique, or Ciblé without Winner (subType=upgradable)
    // all = all users (no subType filter)
    if (filter === 'activatable') {
      params.subType = 'none';
    } else if (filter === 'upgradable') {
      params.subType = 'upgradable';
    }

    // Add search by name if provided (same as MesFilleuls.tsx line 150-152)
    if (search) {
      params.name = search;
    }

    const response = await this.getReferredUsers(params);

    // Transform response to match expected format for ActivationBalance page
    // Response structure from getReferredUsers: { success, data: { referredUsers, totalPages, totalCount, page } }
    // handleApiResponse returns response.body.data, so we need to add referrals inside data
    if (response.isSuccessByStatusCode && response.body) {
      // Handle both nested (data.referredUsers) and flat (referredUsers) response structures
      const responseData = response.body.data || response.body;
      const users = responseData.referredUsers || responseData.referrals || [];

      const transformedReferrals = users
        .filter((user: any) => user && user._id) // Filter out null/undefined users
        .map((user: any) => {
          const types: string[] = user.activeSubscriptionTypes?.length ? user.activeSubscriptionTypes : (user.activeSubscriptions || []);
          const hasPack = types.includes('CLASSIQUE') || types.includes('CIBLE');
          return {
            _id: user._id,
            name: user.name || `${user.firstName || ''} ${user.lastName || ''}`.trim() || 'Utilisateur',
            email: user.email,
            phoneNumber: user.phoneNumber,
            avatar: user.avatar,
            referralLevel: user.referralLevel || user.level || 1,
            hasActiveSubscription: types.length > 0,
            currentSubscriptionType: ['WINNER', 'CIBLE', 'CLASSIQUE'].find(t => types.includes(t)) || null,
            canUpgrade: types.includes('CLASSIQUE') && !types.includes('CIBLE'),
            canUpgradeToWinner: hasPack && !types.includes('WINNER'),
            createdAt: user.createdAt
          };
        });

      // Add transformed data inside response.body.data so handleApiResponse picks it up
      if (response.body.data) {
        response.body.data = {
          ...response.body.data,
          referrals: transformedReferrals,
          total: responseData.totalCount || responseData.total || transformedReferrals.length,
          page: page,
          pages: responseData.totalPages || Math.ceil((responseData.totalCount || transformedReferrals.length) / limit)
        };
      } else {
        response.body = {
          ...response.body,
          referrals: transformedReferrals,
          total: responseData.totalCount || responseData.total || transformedReferrals.length,
          page: page,
          pages: responseData.totalPages || Math.ceil((responseData.totalCount || transformedReferrals.length) / limit)
        };
      }
    }

    return response;
  }

  /**
   * Sponsor a referral's activation
   * @param beneficiaryId - The user ID to sponsor
   * @param subscriptionType - "CLASSIQUE" | "CIBLE" | "UPGRADE" | "WINNER" (Winner price follows the filleul's current pack)
   */
  async sponsorReferralActivation(beneficiaryId: string, subscriptionType: 'CLASSIQUE' | 'CIBLE' | 'UPGRADE' | 'WINNER'): Promise<ApiResponse> {
    return await this.post('/activation-balance/sponsor', {
      body: { beneficiaryId, subscriptionType }
    });
  }

  /**
   * Get sponsored activation history (sponsorship records only - who you sponsored)
   * @param page - Page number (default 1)
   * @param limit - Items per page (default 20)
   */
  async getSponsoredHistory(page: number = 1, limit: number = 20): Promise<ApiResponse> {
    return await this.get(`/activation-balance/history?page=${page}&limit=${limit}`);
  }

  /**
   * Get all activation balance transactions (transfers in/out, sponsorships)
   * This gives a complete view of all transactions affecting activation balance
   * @param page - Page number (default 1)
   * @param limit - Items per page (default 20)
   */
  async getActivationTransactionHistory(page: number = 1, limit: number = 20): Promise<ApiResponse> {
    return await this.get(`/transactions/activation-history?page=${page}&limit=${limit}`);
  }

  // ==================== CHAT & MESSAGING ====================

  /**
   * Get user's conversations
   */
  async getConversations(page: number = 1, limit: number = 20): Promise<ApiResponse> {
    return await this.get(`/chat/conversations?page=${page}&limit=${limit}`);
  }

  /**
   * Get user's archived conversations
   */
  async getArchivedConversations(page: number = 1, limit: number = 20): Promise<ApiResponse> {
    return await this.get(`/chat/conversations/archived?page=${page}&limit=${limit}`);
  }

  /**
   * Get or create a conversation with another user
   */
  async getOrCreateConversation(participantId: string): Promise<ApiResponse> {
    return await this.post('/chat/conversations', {
      body: { participantId }
    });
  }

  /**
   * Get a single conversation by ID
   */
  async getConversation(conversationId: string): Promise<ApiResponse> {
    return await this.get(`/chat/conversations/${conversationId}`);
  }

  /**
   * Archive a conversation (hides it but preserves data)
   */
  async archiveConversation(conversationId: string): Promise<ApiResponse> {
    return await this.post(`/chat/conversations/${conversationId}/archive`);
  }

  /**
   * Unarchive a conversation (restores it to chat list)
   */
  async unarchiveConversation(conversationId: string): Promise<ApiResponse> {
    return await this.post(`/chat/conversations/${conversationId}/unarchive`);
  }

  /**
   * Delete a conversation (DEPRECATED - use archiveConversation instead)
   * @deprecated Use archiveConversation() instead
   */
  async deleteConversation(conversationId: string): Promise<ApiResponse> {
    return await this.delete(`/chat/conversations/${conversationId}`);
  }

  /**
   * Bulk delete conversations (DEPRECATED - use bulkArchiveConversations instead)
   * @deprecated Use bulkArchiveConversations() instead
   */
  async bulkDeleteConversations(conversationIds: string[]): Promise<ApiResponse> {
    return await this.post('/chat/conversations/bulk-delete', {
      body: { conversationIds }
    });
  }

  /**
   * Bulk archive conversations
   */
  async bulkArchiveConversations(conversationIds: string[]): Promise<ApiResponse> {
    return await this.post('/chat/conversations/bulk-archive', {
      body: { conversationIds }
    });
  }

  /**
   * Mark conversation as read
   */
  async markConversationAsRead(conversationId: string): Promise<ApiResponse> {
    return await this.patch(`/chat/conversations/${conversationId}/read`);
  }

  /**
   * Get messages in a conversation
   */
  async getMessages(conversationId: string, page: number = 1, limit: number = 50): Promise<ApiResponse> {
    return await this.get(`/chat/conversations/${conversationId}/messages?page=${page}&limit=${limit}`);
  }

  /**
   * Send a text message
   */
  async sendMessage(conversationId: string, content: string, replyToId?: string): Promise<ApiResponse> {
    return await this.post('/chat/messages', {
      body: { conversationId, content, type: 'text', replyToId }
    });
  }

  /**
   * Send a document
   */
  async sendDocument(conversationId: string, file: File, caption?: string): Promise<ApiResponse> {
    const fields: Record<string, string> = {
      conversationId
    };

    if (caption) {
      fields.content = caption;
    }

    return await this.uploadFiles({
      endpoint: '/chat/messages/document',
      files: [file],
      fieldName: 'document',
      fields,
      httpMethod: 'POST'
    });
  }

  /**
   * Refresh document signed URL (for expired URLs)
   */
  async refreshDocumentUrl(messageId: string): Promise<ApiResponse> {
    return await this.get(`/chat/messages/${messageId}/document-url`);
  }

  /**
   * Delete a message
   */
  async deleteMessage(messageId: string): Promise<ApiResponse> {
    return await this.delete(`/chat/messages/${messageId}`);
  }

  /**
   * Bulk delete messages
   */
  async bulkDeleteMessages(messageIds: string[]): Promise<ApiResponse> {
    return await this.post('/chat/messages/bulk-delete', {
      body: { messageIds }
    });
  }

  /**
   * Forward messages to conversations
   */
  async forwardMessages(messageIds: string[], targetConversationIds: string[]): Promise<ApiResponse> {
    return await this.post('/chat/messages/forward', {
      body: { messageIds, targetConversationIds }
    });
  }

  /**
   * Accept a conversation (removes message limit)
   */
  async acceptConversation(conversationId: string): Promise<ApiResponse> {
    return await this.post(`/chat/conversations/${conversationId}/accept`);
  }

  /**
   * Report a conversation (blocks further messages)
   */
  async reportConversation(conversationId: string): Promise<ApiResponse> {
    return await this.post(`/chat/conversations/${conversationId}/report`);
  }

  /**
   * Block a conversation
   */
  async blockConversation(conversationId: string): Promise<ApiResponse> {
    return await this.post(`/chat/conversations/${conversationId}/block`);
  }

  /**
   * Search users for starting a chat
   */
  async searchUsers(query: {
    search?: string;
    status?: 'active' | 'blocked' | 'deleted';
    country?: string;
    profession?: string;
    interests?: string;
    page?: number;
    limit?: number;
  }): Promise<ApiResponse> {
    const params = new URLSearchParams();
    Object.entries(query).forEach(([key, value]) => {
      if (value !== undefined) {
        params.append(key, value.toString());
      }
    });
    return await this.get(`/users/admin/users?${params.toString()}`);
  }

  // ==================== STATUS / STORIES ====================

  /**
   * Get status feed
   */
  async getStatuses(page: number = 1, limit: number = 20, category?: string): Promise<ApiResponse> {
    const params = new URLSearchParams({ page: page.toString(), limit: limit.toString() });
    if (category) {
      params.append('category', category);
    }
    return await this.get(`/chat/statuses?${params.toString()}`);
  }

  /**
   * Get a single status
   */
  async getStatus(statusId: string): Promise<ApiResponse> {
    return await this.get(`/chat/statuses/${statusId}`);
  }

  /**
   * Create a new status
   */
  async createStatus(data: {
    category: string;
    contentType: 'text' | 'image' | 'video' | 'flyer';
    content?: string;
    media?: File;
    duration?: number;
  }): Promise<ApiResponse> {
    const fields: Record<string, string> = {
      category: data.category,
      contentType: data.contentType
    };

    if (data.content) {
      fields.content = data.content;
    }

    if (data.duration) {
      fields.duration = data.duration.toString();
    }

    if (data.media) {
      return await this.uploadFiles({
        endpoint: '/chat/statuses',
        files: [data.media],
        fieldName: 'media',
        fields,
        httpMethod: 'POST'
      });
    } else {
      // Text-only status, no file upload needed
      return await this.post('/chat/statuses', {
        body: fields
      });
    }
  }

  /**
   * Delete own status
   */
  async deleteStatus(statusId: string): Promise<ApiResponse> {
    return await this.delete(`/chat/statuses/${statusId}`);
  }

  /**
   * Like a status
   */
  async likeStatus(statusId: string): Promise<ApiResponse> {
    return await this.post(`/chat/statuses/${statusId}/like`);
  }

  /**
   * Unlike a status
   */
  async unlikeStatus(statusId: string): Promise<ApiResponse> {
    return await this.delete(`/chat/statuses/${statusId}/like`);
  }

  /**
   * Repost a status
   */
  async repostStatus(statusId: string): Promise<ApiResponse> {
    return await this.post(`/chat/statuses/${statusId}/repost`);
  }

  /**
   * Record a view on a status
   */
  async viewStatus(statusId: string): Promise<ApiResponse> {
    return await this.post(`/chat/statuses/${statusId}/view`);
  }

  /**
   * Get status interactions (likes, reposts, views)
   */
  async getStatusInteractions(statusId: string, type: 'like' | 'repost' | 'view'): Promise<ApiResponse> {
    return await this.get(`/chat/statuses/${statusId}/interactions?type=${type}`);
  }

  /**
   * Reply to a status (opens a chat with the author)
   */
  async replyToStatus(statusId: string, content: string): Promise<ApiResponse> {
    return await this.post(`/chat/statuses/${statusId}/reply`, {
      body: { content }
    });
  }

  // ==================== SBC ADS NETWORK ====================
  // Annonceurs pay to get a creative onto diffuseurs' WhatsApp statuses;
  // diffuseurs are paid per verified view. Served by advertising-service.

  /** What a given budget buys, before any money moves. */
  async getAdsQuote(amount: number): Promise<ApiResponse> {
    return await this.get('/advertising/campaigns/quote', {
      queryParameters: { amount }
    });
  }

  async createAdsCampaign(body: {
    title: string;
    description?: string;
    mediaFileId: string;
    mediaType: 'image' | 'video';
    mediaMimeType?: string;
    suggestedCaption?: string;
    contactWhatsapp?: string;
    contactPhone?: string;
    websiteUrl?: string;
    targeting?: Record<string, unknown>;
    amount: number;
  }): Promise<ApiResponse> {
    return await this.post('/advertising/campaigns', { body });
  }

  /** Whether the network is open yet, and when it opens. No auth: the splash
   *  has to render before anyone signs in. */
  async getAdsLaunchState(): Promise<ApiResponse> {
    return await this.get('/advertising/launch', { requiresAuth: false });
  }

  async getMyAdsCampaigns(filters?: Record<string, unknown>): Promise<ApiResponse> {
    return await this.get('/advertising/campaigns', { queryParameters: filters });
  }

  async getAdsCampaign(campaignId: string): Promise<ApiResponse> {
    return await this.get(`/advertising/campaigns/${campaignId}`);
  }

  async getAdsCampaignPerformance(campaignId: string): Promise<ApiResponse> {
    return await this.get(`/advertising/campaigns/${campaignId}/performance`);
  }

  /**
   * Editable until the campaign is over: a draft, a refusal, and a paid campaign
   * awaiting validation take any field except the budget (that money already
   * moved). A campaign already being diffused takes ONLY `targeting`; its
   * creative changes through requestAdsMediaChange (validated by an admin).
   */
  async updateAdsCampaign(campaignId: string, body: Record<string, unknown>): Promise<ApiResponse> {
    return await this.patch(`/advertising/campaigns/${campaignId}`, { body });
  }

  /**
   * How many diffuseurs a targeting actually reaches, and roughly how many views
   * they could deliver. Called as the annonceur edits their filters so an
   * unservable audience is caught before they pay for it.
   */
  async getAdsReach(body: { targeting: Record<string, unknown>; amount?: number; targetUniqueViews?: number }): Promise<ApiResponse> {
    return await this.post('/advertising/campaigns/reach', { body });
  }

  /** Sends the creative to moderation. Nothing is diffused before an admin approves. */
  async submitAdsCampaign(campaignId: string): Promise<ApiResponse> {
    return await this.post(`/advertising/campaigns/${campaignId}/submit`);
  }

  /**
   * A free « annonce solidaire » (avis de recherche, collecte pour un malade).
   * `mediaFileId` is the upload; the server keeps a copy with the SBC band and
   * sends the ad to validation. Nothing to pay.
   */
  async createFreeAd(body: {
    category: 'avis_de_recherche' | 'collecte_sante' | 'autre_solidaire';
    title: string;
    description?: string;
    mediaFileId: string;
    suggestedCaption?: string;
    contactPhone: string;
    contactWhatsapp?: string;
    targeting?: Record<string, unknown>;
  }): Promise<ApiResponse> {
    return await this.post('/advertising/campaigns/free', { body });
  }

  /** Stops a live free ad (the person was found, the money raised). */
  async endFreeAd(campaignId: string): Promise<ApiResponse> {
    return await this.post(`/advertising/campaigns/${campaignId}/end`);
  }

  /**
   * Opens the payment session. Returns a sessionId; build the payment page URL
   * with generatePaymentUrl(), same as subscriptions.
   */
  /** Cancels an unpaid campaign — the approval is forfeited with it. */
  async cancelAdsCampaign(campaignId: string): Promise<ApiResponse> {
    return await this.post(`/advertising/campaigns/${campaignId}/cancel`);
  }

  async payAdsCampaign(campaignId: string, opts: { useBalance?: boolean } = {}): Promise<ApiResponse> {
    return await this.post(`/advertising/campaigns/${campaignId}/pay`, { body: { useBalance: opts.useBalance === true } });
  }

  /** Pause a live campaign (stops new offers/top-ups). Resumable, no money moves. */
  async pauseAdsCampaign(campaignId: string): Promise<ApiResponse> {
    return await this.post(`/advertising/campaigns/${campaignId}/pause`);
  }

  /** Relaunch a paused campaign back to active. */
  async resumeAdsCampaign(campaignId: string): Promise<ApiResponse> {
    return await this.post(`/advertising/campaigns/${campaignId}/resume`);
  }

  /**
   * Propose a new creative for a live or paused campaign. Our team validates it
   * before it replaces the current one, which stays online meanwhile.
   */
  async requestAdsMediaChange(
    campaignId: string,
    data: { mediaFileId: string; mediaType: 'image' | 'video'; mediaMimeType?: string },
  ): Promise<ApiResponse> {
    return await this.post(`/advertising/campaigns/${campaignId}/media-change`, { body: data });
  }

  /** Withdraw a creative replacement that has not been validated yet. */
  async withdrawAdsMediaChange(campaignId: string): Promise<ApiResponse> {
    return await this.delete(`/advertising/campaigns/${campaignId}/media-change`);
  }

  /** An unfilled campaign: bank the unspent budget as credit, or keep waiting. */
  async decideAdsCampaign(campaignId: string, decision: 'bank' | 'wait'): Promise<ApiResponse> {
    return await this.post(`/advertising/campaigns/${campaignId}/decide`, {
      body: { decision }
    });
  }

  async getAdsLeaderboard(filters?: Record<string, unknown>): Promise<ApiResponse> {
    return await this.get('/advertising/campaigns/leaderboard', { queryParameters: filters });
  }

  // --- Diffuseur side ---

  /** Eligibility plus the list of profile fields still missing. */
  async getDiffuseurEligibility(): Promise<ApiResponse> {
    return await this.get('/advertising/diffuseurs/eligibility');
  }

  async enrollAsDiffuseur(declaredAverageViews: number): Promise<ApiResponse> {
    return await this.post('/advertising/diffuseurs/enroll', {
      body: { declaredAverageViews }
    });
  }

  /** 404 here means "not a diffuseur yet", not an error. */
  async getMyDiffuseurProfile(): Promise<ApiResponse> {
    return await this.get('/advertising/diffuseurs/me');
  }

  /** Live free « annonces solidaires » to post: nothing to accept, nothing to verify. */
  async getFreeAdsToShare(): Promise<ApiResponse> {
    return await this.get('/advertising/diffuseurs/free-ads');
  }

  async getMyParticipations(filters?: Record<string, unknown>): Promise<ApiResponse> {
    return await this.get('/advertising/diffuseurs/me/participations', {
      queryParameters: filters
    });
  }

  /** First to accept wins, so this can legitimately fail on a live offer. */
  async acceptParticipation(participationId: string): Promise<ApiResponse> {
    return await this.post(`/advertising/diffuseurs/participations/${participationId}/accept`);
  }

  async declineParticipation(participationId: string): Promise<ApiResponse> {
    return await this.post(`/advertising/diffuseurs/participations/${participationId}/decline`);
  }

  /**
   * Self-declared "I posted it". Not proof — it starts the 24h clock so we can
   * remind them to verify before the status expires.
   */
  async markParticipationPosted(participationId: string): Promise<ApiResponse> {
    return await this.post(`/advertising/diffuseurs/participations/${participationId}/mark-posted`);
  }

  /** Undo for a premature « J'ai publié » — only while the day is unverified. */
  async unmarkParticipationPosted(participationId: string): Promise<ApiResponse> {
    return await this.post(`/advertising/diffuseurs/participations/${participationId}/unmark-posted`);
  }

  /** The test campaign only: back to day 1, now. Refused once validated or while a video is in review. */
  async restartTestParticipation(participationId: string): Promise<ApiResponse> {
    return await this.post(`/advertising/diffuseurs/participations/${participationId}/restart-test`);
  }

  // --- WhatsApp verification ---

  /** Free verification slots. 0 means every session is busy; try later. */
  async getVerificationCapacity(): Promise<ApiResponse> {
    return await this.get('/advertising/verification/capacity');
  }

  /**
   * Opens a WhatsApp link session. Answers 503 with Retry-After when all slots
   * are taken — that is a queue signal, not a failure.
   */
  async startVerification(
    participationId: string,
    options: { method?: 'qr' | 'code'; phoneNumber?: string } = {},
  ): Promise<ApiResponse> {
    return await this.post(`/advertising/verification/participations/${participationId}/start`, {
      body: { method: options.method ?? 'qr', phoneNumber: options.phoneNumber },
    });
  }

  /** Poll for the QR code, then for the verdict. */
  async getVerificationSession(sessionId: string): Promise<ApiResponse> {
    return await this.get(`/advertising/verification/sessions/${sessionId}`, {
      skipDeduplication: true
    });
  }

  async cancelVerification(sessionId: string): Promise<ApiResponse> {
    return await this.delete(`/advertising/verification/sessions/${sessionId}`);
  }

  // --- Manual (video-proof) verification ---

  /** Issue an on-screen code and open the upload window for the current day. */
  async generateManualVerifyCode(participationId: string): Promise<ApiResponse> {
    return await this.post(`/advertising/verification/participations/${participationId}/manual/code`);
  }

  /** Attach the uploaded screen recording (settings fileId) to the live code. */
  async submitManualVerifyVideo(participationId: string, videoFileId: string): Promise<ApiResponse> {
    return await this.post(`/advertising/verification/participations/${participationId}/manual/video`, {
      body: { videoFileId },
    });
  }

  /** Latest manual-verification state for a participation. */
  async getManualVerifyStatus(participationId: string): Promise<ApiResponse> {
    return await this.get(`/advertising/verification/participations/${participationId}/manual/status`, {
      skipDeduplication: true,
    });
  }

  // --- Advertising balance (user-service) ---

  async getAdvertisingBalance(): Promise<ApiResponse> {
    return await this.get('/advertising-balance');
  }

  /** The only way out of the advertising balance: transfer to the main balance. */
  async transferAdvertisingBalance(amount: number): Promise<ApiResponse> {
    return await this.post('/advertising-balance/transfer', { body: { amount } });
  }

  // ==================== SBC LOVE ====================
  // sbclove-service behind the gateway. Browsing and interests are gated
  // server-side by the weekly session window (423 Locked outside it); managing
  // your own profile is allowed anytime.

  /** Kill-switch + weekly window. Drives the Home tile and the page banner. */
  async getLoveStatus(): Promise<ApiResponse> {
    return await this.get('/sbclove/status');
  }

  async getMyLoveProfile(): Promise<ApiResponse> {
    return await this.get('/sbclove/profiles/me');
  }

  async createLoveProfile(body: {
    displayName?: string;
    intention: string;
    otherIntentionText?: string;
    description: string;
  }): Promise<ApiResponse> {
    return await this.post('/sbclove/profiles', { body });
  }

  async updateLoveProfile(body: {
    displayName?: string;
    intention?: string;
    otherIntentionText?: string;
    description?: string;
  }): Promise<ApiResponse> {
    return await this.put('/sbclove/profiles/me', { body });
  }

  async uploadLovePhotos(files: File[]): Promise<ApiResponse> {
    return await this.uploadFiles({
      endpoint: '/sbclove/profiles/me/photos',
      files,
      fieldName: 'photos',
    });
  }

  /**
   * fileId travels in the query: stored ids carry a folder prefix ("sbclove/…"),
   * so the slash cannot sit in the path, and the gateway drops DELETE bodies.
   */
  async deleteLovePhoto(fileId: string): Promise<ApiResponse> {
    return await this.delete(`/sbclove/profiles/me/photos?fileId=${encodeURIComponent(fileId)}`);
  }

  /** Window-gated. Answers 423 when the weekly session is closed. */
  async browseLoveProfiles(page = 1, limit = 20): Promise<ApiResponse> {
    return await this.get('/sbclove/profiles', { queryParameters: { page, limit } });
  }

  async expressLoveInterest(profileId: string): Promise<ApiResponse> {
    return await this.post(`/sbclove/profiles/${profileId}/interest`);
  }

  /** Sent interests; the remaining weekly quota rides in `body.meta`. */
  async getMyLoveInterests(): Promise<ApiResponse> {
    return await this.get('/sbclove/interests/me');
  }

  async getMyLoveMatches(): Promise<ApiResponse> {
    return await this.get('/sbclove/matches/me');
  }

  async setLoveContactChoice(matchId: string, choice: 'wants_contact' | 'declined'): Promise<ApiResponse> {
    return await this.post(`/sbclove/matches/${matchId}/contact-choice`, { body: { choice } });
  }

  /** Only once contact is unlocked on both sides. Returns a chat conversationId. */
  async openLoveMatchChat(matchId: string): Promise<ApiResponse> {
    return await this.post(`/sbclove/matches/${matchId}/chat`);
  }

  async reportLoveProfile(profileId: string, reason: string): Promise<ApiResponse> {
    return await this.post(`/sbclove/profiles/${profileId}/report`, { body: { reason } });
  }

  async blockLoveProfile(profileId: string): Promise<ApiResponse> {
    return await this.post(`/sbclove/profiles/${profileId}/block`);
  }

  // ==================== SBC EVENT (ticketing + resale) ====================
  // URL prefix is /tickets (not /events) because /api/events is owned by
  // settings-service's community-events feature. Product brand is "SBC Event".

  /** Public events feed. `params` supports q, city, category, dateFrom, dateTo, priceMin, priceMax, limit, skip. */
  async listPublicEvents(params: Record<string, any> = {}): Promise<ApiResponse> {
    return await this.get('/tickets/public/events', { requiresAuth: false, queryParameters: params });
  }

  async getPublicEventBySlug(slug: string): Promise<ApiResponse> {
    return await this.get(`/tickets/public/events/${encodeURIComponent(slug)}`, { requiresAuth: false });
  }

  /** Create a primary ticket order. Returns { orderId, paymentSessionId, total }. */
  async createTicketOrder(body: {
    eventId: string;
    items: Array<{ ticketTypeId: string; quantity: number }>;
    holder: { firstName: string; lastName: string; phone: string; email?: string };
  }): Promise<ApiResponse> {
    return await this.post('/tickets/orders', { body });
  }

  async getTicketOrder(orderId: string): Promise<ApiResponse> {
    return await this.get(`/tickets/orders/${orderId}`);
  }

  /** Mes billets — set past=true to fetch past events. */
  async listMyTickets(params: { past?: boolean; limit?: number; skip?: number } = {}): Promise<ApiResponse> {
    return await this.get('/tickets/me/tickets', { queryParameters: params });
  }

  async getMyTicket(ticketId: string): Promise<ApiResponse> {
    return await this.get(`/tickets/me/tickets/${ticketId}`);
  }

  async listMyTicketOrders(params: { limit?: number; skip?: number } = {}): Promise<ApiResponse> {
    return await this.get('/tickets/me/orders', { queryParameters: params });
  }

  // Organizer
  async applyAsOrganizer(payload: {
    displayName: string;
    contactEmail?: string;
    contactPhone?: string;
    bio?: string;
    logoFileId?: string;
  }): Promise<ApiResponse> {
    return await this.post('/tickets/organizer/apply', { body: payload });
  }

  async getMyOrganizer(): Promise<ApiResponse> {
    return await this.get('/tickets/organizer/me');
  }

  async listMyOrganizerEvents(params: Record<string, any> = {}): Promise<ApiResponse> {
    return await this.get('/tickets/organizer/events', { queryParameters: params });
  }

  async createOrganizerEvent(body: Record<string, any>): Promise<ApiResponse> {
    return await this.post('/tickets/organizer/events', { body });
  }

  async updateOrganizerEvent(eventId: string, patch: Record<string, any>): Promise<ApiResponse> {
    return await this.patch(`/tickets/organizer/events/${eventId}`, { body: patch });
  }

  async publishOrganizerEvent(eventId: string): Promise<ApiResponse> {
    return await this.post(`/tickets/organizer/events/${eventId}/publish`);
  }

  async cancelOrganizerEvent(eventId: string, reason?: string): Promise<ApiResponse> {
    return await this.post(`/tickets/organizer/events/${eventId}/cancel`, { body: { reason } });
  }

  async listEventTicketTypes(eventId: string): Promise<ApiResponse> {
    return await this.get(`/tickets/organizer/events/${eventId}/ticket-types`);
  }

  async createEventTicketType(eventId: string, body: Record<string, any>): Promise<ApiResponse> {
    return await this.post(`/tickets/organizer/events/${eventId}/ticket-types`, { body });
  }

  async listEventParticipants(eventId: string, params: Record<string, any> = {}): Promise<ApiResponse> {
    return await this.get(`/tickets/organizer/events/${eventId}/participants`, { queryParameters: params });
  }

  async getOrganizerDashboard(): Promise<ApiResponse> {
    return await this.get('/tickets/organizer/dashboard');
  }

  async getOrganizerFinances(): Promise<ApiResponse> {
    return await this.get('/tickets/organizer/finances');
  }

  /** Direct URL to the CSV export for organizer participant list. Open in a new tab or window.location. */
  getEventParticipantsCsvUrl(eventId: string): string {
    // ApiService.baseUrl is protected but we can rebuild the same URL via
    // a public method. Cheat: read the same env constant the constructor uses.
    return `/api/tickets/organizer/events/${encodeURIComponent(eventId)}/participants.csv`;
  }

  /**
   * Validate a scanned QR token. `expectedEventId` lets the server reject
   * tickets that belong to a different event without a round-trip.
   */
  async scanTicketQr(body: { qrToken: string; expectedEventId?: string; deviceInfo?: string }): Promise<ApiResponse> {
    return await this.post('/tickets/scan', { body });
  }

  // ---- Resale marketplace ----
  async listPublicResale(params: { eventId?: string; limit?: number; skip?: number } = {}): Promise<ApiResponse> {
    return await this.get('/tickets/public/resale', { requiresAuth: false, queryParameters: params });
  }

  async createResaleListing(ticketId: string, askingPrice: number): Promise<ApiResponse> {
    return await this.post(`/tickets/me/tickets/${ticketId}/resale`, { body: { askingPrice } });
  }

  async listMyResaleListings(): Promise<ApiResponse> {
    return await this.get('/tickets/me/resale');
  }

  async cancelMyResaleListing(listingId: string): Promise<ApiResponse> {
    return await this.delete(`/tickets/me/resale/${listingId}`);
  }

  async buyResaleListing(listingId: string, holder: { firstName: string; lastName: string; phone: string; email?: string }): Promise<ApiResponse> {
    return await this.post(`/tickets/resale/${listingId}/buy`, { body: { holder } });
  }

  // ---- Disputes ----
  async openTicketDispute(body: {
    kind: 'RESALE_INVALID_TICKET' | 'RESALE_NOT_RECEIVED' | 'EVENT_NOT_AS_ADVERTISED' | 'OTHER';
    description: string;
    ticketId?: string;
    resaleOrderId?: string;
  }): Promise<ApiResponse> {
    return await this.post('/tickets/me/disputes', { body });
  }

  async listMyDisputes(): Promise<ApiResponse> {
    return await this.get('/tickets/me/disputes');
  }

  /** Organizer's dedicated event earnings and the min transfer threshold. */
  async getEventOrganizerBalance(): Promise<ApiResponse> {
    return await this.get('/event-organizer-balance');
  }

  async transferEventOrganizerBalanceToMain(amount: number): Promise<ApiResponse> {
    return await this.post('/event-organizer-balance/transfer', { body: { amount } });
  }
}

// Create and export singleton instance
export const sbcApiService = new SBCApiService();
