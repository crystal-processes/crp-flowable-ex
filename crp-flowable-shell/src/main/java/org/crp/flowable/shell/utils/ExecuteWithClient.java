package org.crp.flowable.shell.utils;

import tools.jackson.databind.JsonNode;
import org.apache.http.impl.client.CloseableHttpClient;

@FunctionalInterface
public interface ExecuteWithClient {
    JsonNode execute(CloseableHttpClient client);
}
