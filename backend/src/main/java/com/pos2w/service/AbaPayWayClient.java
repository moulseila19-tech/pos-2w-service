package com.pos2w.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pos2w.exception.PaymentGatewayException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestTemplate;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.HexFormat;
import java.util.Map;

@Slf4j
@Component
public class AbaPayWayClient {

    private final RestTemplate restTemplate;
    private final ObjectMapper objectMapper;
    private final String baseUrl;
    private final String merchantId;
    private final String apiKey;

    public AbaPayWayClient(
            @Value("${aba.payway.base-url}") String baseUrl,
            @Value("${aba.payway.merchant-id}") String merchantId,
            @Value("${aba.payway.api-key}") String apiKey) {
        this.restTemplate = new RestTemplate();
        this.objectMapper = new ObjectMapper();
        this.baseUrl = baseUrl;
        this.merchantId = merchantId;
        this.apiKey = apiKey;
    }

    public AbaTransactionResult createTransaction(String txnId, BigDecimal amount, String currency, String description) {
        String hash = computeHash(merchantId + txnId + amount.toPlainString() + currency + apiKey);

        Map<String, Object> body = Map.of(
                "merchant_id", merchantId,
                "transaction_id", txnId,
                "amount", amount.toPlainString(),
                "currency", currency,
                "description", description,
                "payment_option", "abaqr",
                "hash", hash
        );

        try {
            ResponseEntity<String> response = restTemplate.postForEntity(
                    baseUrl + "/transaction/create",
                    new HttpEntity<>(body, jsonHeaders()),
                    String.class
            );
            JsonNode root = objectMapper.readTree(response.getBody());
            String statusCode = root.path("status").path("code").asText();
            if (!"00".equals(statusCode)) {
                String msg = root.path("status").path("message").asText("ABA PayWay error");
                throw new PaymentGatewayException("ABA PayWay rejected transaction: " + msg);
            }
            String qrString = root.path("qr_string").asText();
            return new AbaTransactionResult(txnId, qrString, response.getBody());
        } catch (RestClientException e) {
            throw new PaymentGatewayException("ABA PayWay unreachable: " + e.getMessage(), e);
        } catch (PaymentGatewayException e) {
            throw e;
        } catch (Exception e) {
            throw new PaymentGatewayException("Unexpected ABA PayWay error: " + e.getMessage(), e);
        }
    }

    public String checkTransactionStatus(String txnId) {
        try {
            String hash = computeHash(merchantId + txnId + apiKey);
            String url = baseUrl + "/transaction/status?merchant_id=" + merchantId
                    + "&transaction_id=" + txnId + "&hash=" + hash;

            ResponseEntity<String> response = restTemplate.getForEntity(url, String.class);
            JsonNode root = objectMapper.readTree(response.getBody());
            return root.path("transaction").path("status").asText("PENDING");
        } catch (Exception e) {
            log.warn("Failed to check ABA transaction status for {}: {}", txnId, e.getMessage());
            throw new PaymentGatewayException("Failed to check ABA transaction status", e);
        }
    }

    private String computeHash(String data) {
        try {
            Mac mac = Mac.getInstance("HmacSHA512");
            mac.init(new SecretKeySpec(apiKey.getBytes(StandardCharsets.UTF_8), "HmacSHA512"));
            byte[] bytes = mac.doFinal(data.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(bytes);
        } catch (Exception e) {
            throw new IllegalStateException("HMAC computation failed", e);
        }
    }

    private HttpHeaders jsonHeaders() {
        HttpHeaders h = new HttpHeaders();
        h.setContentType(MediaType.APPLICATION_JSON);
        return h;
    }

    public record AbaTransactionResult(String transactionId, String qrString, String rawResponse) {}
}
