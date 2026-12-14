export { renderOtpEmail } from "./templates/otpEmail";
export type { RenderedEmail } from "./templates/otpEmail";
export { renderWaitlistWelcomeEmail } from "./templates/waitlistWelcomeEmail";
export type { WaitlistWelcomeInput } from "./templates/waitlistWelcomeEmail";
export { renderInsiderCodeEmail } from "./templates/insiderCodeEmail";
export type { InsiderCodeEmailInput } from "./templates/insiderCodeEmail";
export { renderCustomerWelcomeEmail } from "./templates/customerWelcomeEmail";
export type { CustomerWelcomeInput } from "./templates/customerWelcomeEmail";
export {
  ConsoleEmailSender,
  ResendEmailSender,
  createEmailSender,
  createInsiderEmailSender,
  createNewsletterSender,
  sendEmailSafely,
} from "./sender/emailSender";
export type { EmailSender } from "./sender/emailSender";
export {
  renderOrderConfirmationEmail,
  renderNewOrderAlertEmail,
  renderCustomerCancelledAlertEmail,
  renderOrderCancelledEmail,
  renderOrderAttentionAlertEmail,
  renderOrderDeliveredEmail,
  renderInvoiceEmail,
  renderOrderShippedEmail,
  renderRefundEmail,
  maskUpi,
} from "./templates/orderEmails";
export type {
  OrderDeliveryEmailInput,
  InvoiceEmailInput,
  OrderEmailInput,
  RefundEmailInput,
} from "./templates/orderEmails";
export {
  renderContactAlertEmail,
  renderWarrantyClaimAlertEmail,
  renderComplaintAckEmail,
} from "./templates/contactEmails";
export type {
  ContactAlertInput,
  WarrantyClaimAlertInput,
  ComplaintAckInput,
} from "./templates/contactEmails";
export {
  renderPreorderConfirmedEmail,
  rupeesText,
} from "./templates/preorderEmails";
export type { PreorderEmailInput } from "./templates/preorderEmails";
export {
  renderInsiderApplicationEmail,
  renderInviteRewardEmail,
} from "./templates/insiderAccessEmails";
export {
  renderNewsletterEmail,
  sanitizeNewsletterHtml,
} from "./templates/newsletterEmail";
export type { NewsletterEmailInput } from "./templates/newsletterEmail";
export {
  renderReviewRequestEmail,
  type ReviewRequestEmailInput,
} from "./templates/reviewRequestEmail";
