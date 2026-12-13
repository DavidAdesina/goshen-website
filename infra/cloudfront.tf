# Origin Access Control: CloudFront signs its requests to the private bucket
# so S3 knows they come from THIS distribution. (The older OAI method is not
# allowed on flat-rate plans.)
resource "aws_cloudfront_origin_access_control" "site" {
  name                              = "${var.project_name}-oac"
  origin_access_control_origin_type = "s3"
  signing_behavior                  = "always"
  signing_protocol                  = "sigv4"
}

# AWS's own caching policy for static sites. It respects the Cache-Control
# header each file is uploaded with (deploy/deploy.mjs sets these: a year for
# hashed pictures, 5 minutes for pages). The Free plan only allows AWS-managed
# cache policies, not custom ones.
data "aws_cloudfront_cache_policy" "caching_optimized" {
  name = "Managed-CachingOptimized"
}

# For the announcements editor's server (/api/*): never cached, and everything the phone sends
# (its key, the photo, the fingerprint AWS needs to sign the request) passed on, except the
# website's own address (a Lambda function address must receive its own). Both are AWS-managed
# policies, which the Free plan allows.
data "aws_cloudfront_cache_policy" "caching_disabled" {
  name = "Managed-CachingDisabled"
}

data "aws_cloudfront_origin_request_policy" "all_viewer_except_host" {
  name = "Managed-AllViewerExceptHostHeader"
}

# --- Viewer request: www -> apex, and tidy URLs ---
#
# 1. Anything arriving on www.goshenbiblelifeinternational.com gets a 301 to
#    the same page on the apex (query string kept), so Google sees one site.
# 2. A path with no file extension gets ".html" added, so
#    /about works as well as /about.html (people type and share links both
#    ways). This is a silent rewrite: the address bar is unchanged.
resource "aws_cloudfront_function" "viewer_request" {
  name    = "${var.project_name}-viewer-request"
  runtime = "cloudfront-js-2.0"
  comment = "www to apex redirect; extensionless paths to .html"
  publish = true

  code = <<-EOT
    function handler(event) {
      var request = event.request;
      var host = request.headers.host ? request.headers.host.value.toLowerCase() : '';

      if (host.indexOf('www.') === 0) {
        var qs = [];
        for (var key in request.querystring) {
          var item = request.querystring[key];
          if (item.multiValue) {
            item.multiValue.forEach(function (mv) { qs.push(key + '=' + mv.value); });
          } else {
            qs.push(key + '=' + item.value);
          }
        }
        return {
          statusCode: 301,
          statusDescription: 'Moved Permanently',
          headers: {
            location: { value: 'https://${var.domain_name}' + request.uri + (qs.length ? '?' + qs.join('&') : '') }
          }
        };
      }

      var uri = request.uri;
      var lastSegment = uri.substring(uri.lastIndexOf('/') + 1);
      if (lastSegment !== '' && lastSegment.indexOf('.') === -1) {
        request.uri = uri + '.html';
      }
      return request;
    }
  EOT
}

# --- Viewer response: security headers ---
#
# The same headers as the site's deploy/security-headers.json. The pages
# already carry most of the Content Security Policy in a <meta> tag, but
# frame-ancestors and HSTS only work when sent by the server.
#
# Why a function and not a response headers policy: the Free plan only
# allows AWS-managed response header policies, and none of those sends a
# CSP. CloudFront Functions are included in the Free plan.
resource "aws_cloudfront_function" "viewer_response" {
  name    = "${var.project_name}-security-headers"
  runtime = "cloudfront-js-2.0"
  comment = "Adds security headers to every response"
  publish = true

  code = <<-EOT
    function handler(event) {
      var h = event.response.headers;
      h['content-security-policy'] = { value: "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self' https://wa.me; frame-ancestors 'none'; upgrade-insecure-requests" };
      h['strict-transport-security'] = { value: 'max-age=31536000; includeSubDomains' };
      h['x-content-type-options'] = { value: 'nosniff' };
      h['x-frame-options'] = { value: 'DENY' };
      h['referrer-policy'] = { value: 'strict-origin-when-cross-origin' };
      h['permissions-policy'] = { value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()' };
      h['cross-origin-opener-policy'] = { value: 'same-origin' };
      return event.response;
    }
  EOT
}

resource "aws_cloudfront_distribution" "site" {
  enabled             = true
  is_ipv6_enabled     = true
  http_version        = "http2and3"
  default_root_object = "index.html"
  comment             = "Goshen Bible Life website"

  # All edge locations, including Lagos and Johannesburg. Most visitors are
  # in Nigeria, so Hope's PriceClass_100 (Europe and North America only)
  # would have made the site slower for them. On the Free flat-rate plan
  # the price class doesn't change the bill.
  price_class = "PriceClass_All"

  # Flat-rate plans require a WAF web ACL on the distribution (waf.tf).
  web_acl_id = aws_wafv2_web_acl.site.arn

  aliases = [
    var.domain_name,
    "www.${var.domain_name}",
  ]

  origin {
    domain_name              = aws_s3_bucket.site.bucket_regional_domain_name
    origin_id                = "s3-site"
    origin_access_control_id = aws_cloudfront_origin_access_control.site.id
  }

  # The announcements editor's server (editor.tf).
  origin {
    domain_name              = trimsuffix(trimprefix(aws_lambda_function_url.editor.function_url, "https://"), "/")
    origin_id                = "editor-api"
    origin_access_control_id = var.editor_origin_check == "iam" ? aws_cloudfront_origin_access_control.editor[0].id : null

    custom_origin_config {
      http_port              = 80
      https_port             = 443
      origin_protocol_policy = "https-only"
      origin_ssl_protocols   = ["TLSv1.2"]
      origin_read_timeout    = 60 # saving to GitHub can take a while on a busy day
    }

    dynamic "custom_header" {
      for_each = var.editor_origin_check == "header" ? [1] : []
      content {
        name  = "x-origin-verify"
        value = random_password.editor_origin.result
      }
    }
  }

  # /api/* goes to the editor's server. No viewer-request function here: it would add ".html" to
  # addresses like /api/editor/announcements. The security headers are still added.
  ordered_cache_behavior {
    path_pattern             = "/api/*"
    allowed_methods          = ["GET", "HEAD", "OPTIONS", "PUT", "POST", "PATCH", "DELETE"]
    cached_methods           = ["GET", "HEAD"]
    target_origin_id         = "editor-api"
    viewer_protocol_policy   = "https-only"
    compress                 = true
    cache_policy_id          = data.aws_cloudfront_cache_policy.caching_disabled.id
    origin_request_policy_id = data.aws_cloudfront_origin_request_policy.all_viewer_except_host.id

    function_association {
      event_type   = "viewer-response"
      function_arn = aws_cloudfront_function.viewer_response.arn
    }
  }

  default_cache_behavior {
    allowed_methods        = ["GET", "HEAD"]
    cached_methods         = ["GET", "HEAD"]
    target_origin_id       = "s3-site"
    viewer_protocol_policy = "redirect-to-https"
    compress               = true
    cache_policy_id        = data.aws_cloudfront_cache_policy.caching_optimized.id

    function_association {
      event_type   = "viewer-request"
      function_arn = aws_cloudfront_function.viewer_request.arn
    }

    function_association {
      event_type   = "viewer-response"
      function_arn = aws_cloudfront_function.viewer_response.arn
    }
  }

  # The bucket is private and CloudFront can't list it, so S3 answers a
  # missing file with 403, not 404. (These apply to /api/* too, so the editor's server never
  # answers 403 or 404: see api/app.js.) Both are turned into the site's own
  # "page not found" page with a real 404 status. error_caching_min_ttl
  # keeps a typo'd URL from being cached as missing for long.
  custom_error_response {
    error_code            = 403
    response_code         = 404
    response_page_path    = "/404.html"
    error_caching_min_ttl = 60
  }

  custom_error_response {
    error_code            = 404
    response_code         = 404
    response_page_path    = "/404.html"
    error_caching_min_ttl = 60
  }

  restrictions {
    geo_restriction {
      restriction_type = "none"
    }
  }

  # Uses the VALIDATED certificate, so CloudFront is only created once the
  # certificate is actually issued.
  viewer_certificate {
    acm_certificate_arn      = aws_acm_certificate_validation.site.certificate_arn
    ssl_support_method       = "sni-only"
    minimum_protocol_version = "TLSv1.2_2021"
  }

  tags = {
    Name = "Site CDN"
  }
}
