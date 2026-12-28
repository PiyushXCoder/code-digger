#!/usr/bin/env python3
"""Builds web/vendor/logos.js: small product logos for the technology line of a box.

    npm pack @iconify-json/logos && tar xzf iconify-json-logos-*.tgz
    python3 -I tools/logos.py package/icons.json web/vendor/logos.js

Gradients are flattened to one colour, because charts have none.
"""
import json, re, sys

# logo in the set: the names that select it (lower case, compared with the whole technology name)
PICK = {
    'aws': 'aws|amazon web services', 'aws-api-gateway': 'api gateway', 'aws-athena': 'athena', 'aws-aurora': 'aurora|aurora postgresql|aurora mysql',
    'aws-batch': 'aws batch', 'aws-bedrock': 'bedrock', 'aws-cloudfront': 'cloudfront', 'aws-cloudwatch': 'cloudwatch', 'aws-cognito': 'cognito',
    'aws-documentdb': 'documentdb', 'aws-dynamodb': 'dynamodb', 'aws-ec2': 'ec2', 'aws-ecs': 'ecs|elastic container service', 'aws-eks': 'eks|elastic kubernetes service',
    'aws-elasticache': 'elasticache|elasticache redis|elasticache for redis', 'aws-elb': 'elb|alb|nlb|elastic load balancing|elastic load balancer|application load balancer|network load balancer',
    'aws-eventbridge': 'eventbridge', 'aws-fargate': 'fargate|ecs fargate', 'aws-glue': 'aws glue', 'aws-iam': 'aws iam', 'aws-kinesis': 'kinesis|kinesis data streams|kinesis firehose',
    'aws-kms': 'aws kms', 'aws-lambda': 'lambda', 'aws-mq': 'amazon mq|aws mq', 'aws-msk': 'msk|managed streaming for apache kafka', 'aws-neptune': 'neptune',
    'aws-open-search': 'amazon opensearch|amazon opensearch service|aws opensearch', 'aws-rds': 'rds|rds postgresql|rds postgres|rds mysql|rds for postgresql|rds for mysql',
    'aws-redshift': 'redshift', 'aws-route53': 'route 53|route53', 'aws-s3': 's3|simple storage service', 'aws-secrets-manager': 'aws secrets manager',
    'aws-ses': 'ses|simple email service', 'aws-sns': 'sns|simple notification service', 'aws-sqs': 'sqs|simple queue service', 'aws-step-functions': 'step functions', 'aws-waf': 'aws waf',
    'google-cloud': 'google cloud|gcp|google cloud platform', 'google-cloud-run': 'cloud run|google cloud run', 'google-cloud-functions': 'google cloud functions',
    'azure-icon': 'azure|microsoft azure', 'cloudflare-icon': 'cloudflare', 'cloudflare-workers-icon': 'cloudflare workers', 'firebase-icon': 'firebase', 'supabase-icon': 'supabase', 'vercel-icon': 'vercel', 'netlify-icon': 'netlify',
    'postgresql': 'postgresql|postgres', 'mysql-icon': 'mysql', 'mariadb-icon': 'mariadb', 'mongodb-icon': 'mongodb|mongodb atlas', 'redis': 'redis', 'elasticsearch': 'elasticsearch', 'opensearch-icon': 'opensearch',
    'cassandra': 'cassandra', 'clickhouse-icon': 'clickhouse', 'snowflake-icon': 'snowflake', 'databricks-icon': 'databricks', 'influxdb-icon': 'influxdb', 'qdrant-icon': 'qdrant', 'memcached': 'memcached',
    'kafka-icon': 'kafka|confluent kafka', 'rabbitmq-icon': 'rabbitmq', 'nats-icon': 'nats|nats jetstream', 'temporal-icon': 'temporal', 'airflow-icon': 'airflow',
    'nginx': 'nginx', 'traefik-proxy-icon': 'traefik', 'envoy-icon': 'envoy', 'kong-icon': 'kong|kong gateway', 'docker-icon': 'docker', 'kubernetes': 'kubernetes|k8s',
    'vault-icon': 'hashicorp vault|vault', 'consul': 'consul', 'etcd': 'etcd', 'prometheus': 'prometheus', 'grafana': 'grafana', 'datadog-icon': 'datadog', 'sentry-icon': 'sentry',
    'auth0-icon': 'auth0', 'okta-icon': 'okta', 'paypal': 'paypal', 'twilio-icon': 'twilio', 'sendgrid-icon': 'sendgrid', 'slack-icon': 'slack', 'github-icon': 'github', 'gitlab-icon': 'gitlab', 'openai-icon': 'openai', 'anthropic-icon': 'anthropic',
}
source, target = sys.argv[1:3]
data = json.load(open(source)); icons = data['icons']; out = {}; missing = []

def rgb(c):
    c = c.lstrip('#'); c = ''.join(x * 2 for x in c) if len(c) == 3 else c
    return [int(c[i:i + 2], 16) for i in (0, 2, 4)]

for key, names in PICK.items():
    if key not in icons: missing.append(key); continue
    icon = icons[key]; body = icon['body']
    for m in re.finditer(r'<(linear|radial)Gradient\b[^>]*\bid="([^"]+)"[^>]*?(?:/>|>(.*?)</\1Gradient>)', body, re.S):
        stops = [rgb(c) for c in re.findall(r'stop-color="(#[0-9a-fA-F]{3,6})"', m[3] or '')]
        flat = '#%02x%02x%02x' % tuple(round(sum(s[i] for s in stops) / len(stops)) for i in range(3)) if stops else '#888888'
        body = body.replace(f'url(#{m[2]})', flat)
    body = re.sub(r'<(linear|radial)Gradient\b[^>]*?(?:/>|>.*?</\1Gradient>)', '', body, flags=re.S).replace('<defs></defs>', '').replace('currentColor', '#000')
    if 'Gradient' in body or re.search(r'<(script|image|foreignObject|style)|\bon\w+=|https?:', body): missing.append(key + ' (not plain)'); continue
    if icon.get('width', 256) > 1.8 * icon.get('height', 256): missing.append(key + ' (a word, not a symbol)'); continue
    if len(body) > 11000: missing.append(key + ' (too big)'); continue
    # Dark logos need a light backing in dark mode. A shape without a fill is black.
    dark = 'fill=' not in body or any(0.2126 * r + 0.7152 * g + 0.0722 * b < 45 for r, g, b in (rgb(c) for c in re.findall(r'fill="(#[0-9a-fA-F]{3}(?:[0-9a-fA-F]{3})?)"', body)))
    out[key] = {'names': names.split('|'), 'w': icon.get('width', data.get('width', 256)), 'h': icon.get('height', data.get('height', 256)), 'dark': dark and not key.startswith('aws-') and key != 'redis', 'svg': body}
with open(target, 'w') as f:
    f.write('// Made by tools/logos.py from @iconify-json/logos (gilbarbara/logos, CC0-1.0). The logos are trademarks of their owners.\nexport default {\n')
    for k, v in out.items(): f.write(f' {json.dumps(k)}: {json.dumps(v, ensure_ascii=False)},\n')
    f.write('};\n')
print(len(out), 'logos; left out:', missing)
