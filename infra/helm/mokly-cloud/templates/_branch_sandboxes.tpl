{{- define "mkc.validateBranchSandboxes" -}}
{{- if .Values.branchSandboxes.enabled -}}
{{- if eq .Values.environment "preview-pr" -}}{{- fail "PR previews cannot enable branch sandboxes" -}}{{- end -}}
{{- if not .Values.github.enabled -}}{{- fail "Branch sandboxes require GitHub configuration" -}}{{- end -}}
{{- if ne .Values.branchSandboxes.template (trim .Values.branchSandboxes.template) -}}{{- fail "Branch sandbox template must have no surrounding whitespace" -}}{{- end -}}
{{- if and .Values.builds.enabled (eq .Values.branchSandboxes.deploymentId .Values.builds.deploymentId) -}}
{{- fail "Branch sandboxes need a deploymentId apart from builds, whose inventory each reconciler cleans" -}}
{{- end -}}
{{- end -}}
{{- end -}}

{{- define "mkc.branchSandboxEnv" -}}
{{- if .Values.branchSandboxes.enabled }}
- name: MKC_E2B_BRANCH_TEMPLATE
  value: {{ .Values.branchSandboxes.template | quote }}
- name: MKC_E2B_BRANCH_DEPLOYMENT_ID
  value: {{ .Values.branchSandboxes.deploymentId | quote }}
- name: MKC_BRANCH_SANDBOXES_PER_PROCESS
  value: {{ printf "%d" (int64 (default 4 .Values.branchSandboxes.perProcess)) | quote }}
{{- end }}
{{- end -}}
