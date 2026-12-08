variable "notification_channels" {
  type = list(string)
  validation {
    condition     = length(var.notification_channels) > 0 && alltrue([for channel in var.notification_channels : can(regex("^projects/mokly-508518/notificationChannels/[0-9]+$", channel))])
    error_message = "Supply at least one existing operator notification channel in mokly-508518."
  }
}

resource "google_monitoring_alert_policy" "publication_dead_letters" {
  project               = var.project
  display_name          = "mkc-${var.environment}: undelivered publication checks"
  combiner              = "OR"
  enabled               = true
  notification_channels = var.notification_channels
  conditions {
    display_name = "Undelivered publication check dead-letter count is positive"
    condition_matched_log {
      filter = "resource.type=\"k8s_container\" AND resource.labels.namespace_name=\"mkc-${var.environment}\" AND resource.labels.container_name=\"maintenance\" AND jsonPayload.fields.message=\"publication check status\" AND jsonPayload.fields.dead_letter_count>0"
    }
  }
  alert_strategy {
    notification_rate_limit { period = "3600s" }
    auto_close = "1800s"
  }
  documentation {
    mime_type = "text/markdown"
    content   = "The five-minute publication-check-status Job observed undelivered dead letters. Inspect the current count and recover the event using [the operator runbook](https://github.com/mokly-ai/mokly/blob/main/docs/ops/check-recovery.md). A closed incident alone does not prove recovery; verify the same event was delivered."
    links {
      display_name = "Publication check recovery"
      url          = "https://github.com/mokly-ai/mokly/blob/main/docs/ops/check-recovery.md"
    }
  }
}

resource "google_monitoring_alert_policy" "billing_dead_letters" {
  project               = var.project
  display_name          = "mkc-${var.environment}: undelivered billing deliveries"
  combiner              = "OR"
  enabled               = true
  notification_channels = var.notification_channels
  conditions {
    display_name = "Undelivered billing delivery dead-letter count is positive"
    condition_matched_log {
      filter = "resource.type=\"k8s_container\" AND resource.labels.namespace_name=\"mkc-${var.environment}\" AND resource.labels.container_name=\"maintenance\" AND jsonPayload.fields.message=\"billing delivery status\" AND jsonPayload.fields.dead_letter_count>0"
    }
  }
  alert_strategy {
    notification_rate_limit { period = "3600s" }
    auto_close = "1800s"
  }
  documentation {
    mime_type = "text/markdown"
    content   = "The five-minute billing-delivery-status Job observed undelivered billing deliveries. Inspect the event and requeue it with `mkc-api requeue-billing-delivery --event <id>` using [the billing smoke runbook](https://github.com/mokly-ai/mokly/blob/main/docs/ops/billing-smoke.md)."
    links {
      display_name = "Billing delivery recovery"
      url          = "https://github.com/mokly-ai/mokly/blob/main/docs/ops/billing-smoke.md"
    }
  }
}

resource "google_monitoring_alert_policy" "agent_overage_report_stopped" {
  project               = var.project
  display_name          = "mkc-${var.environment}: stopped agent overage report"
  combiner              = "OR"
  enabled               = true
  notification_channels = var.notification_channels
  conditions {
    display_name = "Agent overage report delivery ended"
    condition_matched_log {
      filter = "resource.type=\"k8s_container\" AND resource.labels.namespace_name=\"mkc-${var.environment}\" AND resource.labels.container_name=\"api\" AND jsonPayload.fields.message=\"agent overage report delivery ended\""
    }
  }
  alert_strategy {
    notification_rate_limit { period = "300s" }
    auto_close = "1800s"
  }
  documentation {
    mime_type = "text/markdown"
    content   = "The overage worker stopped a report. Inspect its stored failure and recover eligible reports with mkc-api requeue-overage-reports. Reports that missed the invoice stay stopped."
    links {
      display_name = "Overage report recovery"
      url          = "https://github.com/mokly-ai/mokly/blob/main/docs/ops/check-recovery.md#overage-report-recovery"
    }
  }
}

resource "google_monitoring_alert_policy" "billing_overage_verification_failed" {
  project               = var.project
  display_name          = "mkc-${var.environment}: billing overage verification failed"
  combiner              = "OR"
  enabled               = true
  notification_channels = var.notification_channels
  conditions {
    display_name = "Billing overage verification has a stable mismatch or exhausted retries"
    condition_matched_log {
      filter = "resource.type=\"k8s_container\" AND resource.labels.namespace_name=\"mkc-${var.environment}\" AND resource.labels.container_name=\"api\" AND jsonPayload.fields.message=\"billing overage verification failed\" AND (jsonPayload.fields.outcome=\"field_mismatch\" OR jsonPayload.fields.retry_exhausted=true)"
    }
  }
  alert_strategy {
    notification_rate_limit { period = "3600s" }
    auto_close = "1800s"
  }
  documentation {
    mime_type = "text/markdown"
    content   = "The API found a stable overage catalogue mismatch or an unanswered Stripe read that exceeded its retry budget. Inspect the billing catalogue and provider access before restarting or requeueing work."
    links {
      display_name = "Billing recovery"
      url          = "https://github.com/mokly-ai/mokly/blob/main/docs/ops/check-recovery.md#overage-report-recovery"
    }
  }
}

resource "google_monitoring_alert_policy" "mokly_key_refused" {
  project               = var.project
  display_name          = "mkc-${var.environment}: Mokly key refused"
  combiner              = "OR"
  enabled               = true
  notification_channels = var.notification_channels
  conditions {
    display_name = "Anthropic refused the Mokly key"
    condition_matched_log {
      filter = "resource.type=\"k8s_container\" AND resource.labels.namespace_name=\"mkc-${var.environment}\" AND resource.labels.container_name=\"api\" AND jsonPayload.fields.message=\"mokly key refused\""
    }
  }
  alert_strategy {
    notification_rate_limit { period = "300s" }
    auto_close = "1800s"
  }
  documentation {
    mime_type = "text/markdown"
    content   = "Anthropic refused Mokly's own API key, the Mokly key, or the API found an invalid key value at start. The log entry's refusal field names the cause. Each turn on Mokly credits fails until an operator puts a new key in place. Follow [the Mokly keys runbook](https://github.com/mokly-ai/mokly/blob/main/docs/ops/mokly-keys.md)."
    links {
      display_name = "Mokly key replacement"
      url          = "https://github.com/mokly-ai/mokly/blob/main/docs/ops/mokly-keys.md"
    }
  }
}
