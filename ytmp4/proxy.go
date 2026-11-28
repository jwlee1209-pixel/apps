package main

import (
	"net/url"
	"strings"
)

// 윈도우 인터넷 설정의 ProxyServer 값: "host:port" 또는 "http=host:port;https=host:port"
func parseProxyServer(v string) *url.URL {
	v = strings.TrimSpace(v)
	if v == "" {
		return nil
	}
	pick := ""
	if strings.Contains(v, "=") {
		parts := map[string]string{}
		for _, p := range strings.Split(v, ";") {
			if k, val, ok := strings.Cut(strings.TrimSpace(p), "="); ok {
				parts[strings.ToLower(k)] = strings.TrimSpace(val)
			}
		}
		for _, k := range []string{"https", "http"} {
			if parts[k] != "" {
				pick = parts[k]
				break
			}
		}
	} else {
		pick = strings.Split(v, ";")[0]
	}
	if pick == "" {
		return nil
	}
	if !strings.Contains(pick, "://") {
		pick = "http://" + pick
	}
	u, err := url.Parse(pick)
	if err != nil || u.Host == "" {
		return nil
	}
	return u
}
