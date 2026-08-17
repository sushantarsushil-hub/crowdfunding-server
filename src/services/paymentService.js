const stripeService = require('./stripeService');

/**
 * Service encapsulating payment processing workflows.
 */
class PaymentService {
  async createCheckoutSession(userId, packageId) {
    return await stripeService.createCheckoutSession(userId, packageId);
  }

  async handleWebhookEvent(payload, signature) {
    return await stripeService.handleWebhookEvent(payload, signature);
  }
}

module.exports = new PaymentService();
