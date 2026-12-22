{{/* Common Application metadata. Usage: include "forge.meta" (list "name" "wave") */}}
{{- define "forge.meta" -}}
metadata:
  name: {{ index . 0 }}
  namespace: argocd
  annotations:
    argocd.argoproj.io/sync-wave: {{ index . 1 | quote }}
  finalizers:
    - resources-finalizer.argocd.argoproj.io/foreground
{{- end }}

{{/* Sync policy shared by every platform app. */}}
{{- define "forge.syncPolicy" -}}
syncPolicy:
  automated:
    prune: true
    selfHeal: true
  retry:
    limit: 10
    backoff:
      duration: 10s
      factor: 2
      maxDuration: 3m
  syncOptions:
    - CreateNamespace=true
    - ServerSideApply=true
{{- end }}

{{/* Base domain: install.domain when set, else the top-level domain. */}}
{{- define "forge.domain" -}}
{{- .Values.install.domain | default .Values.domain -}}
{{- end }}

{{/* Repo holding teams/*.yaml: install.forgeConfigRepo, else the Forge repo itself. */}}
{{- define "forge.configRepo" -}}
{{- .Values.install.forgeConfigRepo | default .Values.repoURL -}}
{{- end }}

{{/* Revision of the config repo: the Forge revision when it is the Forge repo, else main. */}}
{{- define "forge.configRevision" -}}
{{- if .Values.install.forgeConfigRepo }}main{{ else }}{{ .Values.targetRevision }}{{ end -}}
{{- end }}
