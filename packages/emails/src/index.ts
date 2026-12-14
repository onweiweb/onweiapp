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
  createCampaignSender,
  sendEmailSafely,
  EMAIL_BATCH_MAX,
} from "./sender/emailSender";
export type { EmailSender, BatchEmailSender } from "./sender/emailSender";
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
export {
  CAMPAIGN_MERGE_FIELDS,
  campaignImageSources,
  campaignPlainText,
  cleanCampaignHtml,
  fillMergeFields,
  imageFileKey,
  mergeFieldsIn,
  renderCampaignEmail,
  rewriteCampaignImages,
  type CampaignEmailInput,
  type CampaignMergeField,
  type CleanedCampaignHtml,
} from "./templates/campaignEmail";
