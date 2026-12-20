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
