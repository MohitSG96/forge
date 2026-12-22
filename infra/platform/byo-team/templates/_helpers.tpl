{{- define "byo.labels" -}}
app.kubernetes.io/managed-by: forge-byo-team
forge.dev/team: {{ .Values.team | quote }}
{{- end -}}
