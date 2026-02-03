#!/usr/bin/env node

/**
 * Feishu MCP Server with HTTP Wrapper
 * Enables Claude to interact with Feishu APIs via HTTP
 */

import express from 'express';
import cors from 'cors';
import axios, { AxiosInstance } from 'axios';
import { z } from 'zod';

// Feishu API Configuration
const FEISHU_APP_ID = process.env.FEISHU_APP_ID || "";
const FEISHU_APP_SECRET = process.env.FEISHU_APP_SECRET || "";
const FEISHU_API_BASE = "https://open.feishu.cn/open-apis";
const PORT = process.env.PORT || 3001;

// Feishu API Client
class FeishuClient {
  private client: AxiosInstance;
  private appId: string;
  private appSecret: string;
  private accessToken: string = "";
  private tokenExpiry: number = 0;

  constructor(appId: string, appSecret: string) {
    this.appId = appId;
    this.appSecret = appSecret;
    this.client = axios.create({
      baseURL: FEISHU_API_BASE,
      headers: {
        "Content-Type": "application/json",
      },
    });
  }

  async getTenantAccessToken(): Promise<string> {
    const now = Date.now();
    if (this.accessToken && this.tokenExpiry > now) {
      return this.accessToken;
    }

    const response = await this.client.post("/auth/v3/tenant_access_token/internal", {
      app_id: this.appId,
      app_secret: this.appSecret,
    });

    this.accessToken = response.data.tenant_access_token;
    this.tokenExpiry = now + (response.data.expire - 60) * 1000;
    return this.accessToken;
  }

  async request(method: string, path: string, data?: any, params?: any) {
    const token = await this.getTenantAccessToken();
    return this.client.request({
      method,
      url: path,
      data,
      params,
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
  }

  async listBitables(pageToken?: string, pageSize: number = 20) {
    const response = await this.request("GET", "/bitable/v1/apps", null, {
      page_token: pageToken,
      page_size: pageSize,
    });
    return response.data;
  }

  async getBitable(appToken: string) {
    const response = await this.request("GET", `/bitable/v1/apps/${appToken}`);
    return response.data;
  }

  async listTables(appToken: string, pageToken?: string, pageSize: number = 20) {
    const response = await this.request("GET", `/bitable/v1/apps/${appToken}/tables`, null, {
      page_token: pageToken,
      page_size: pageSize,
    });
    return response.data;
  }

  async listRecords(appToken: string, tableId: string, viewId?: string, pageToken?: string, pageSize: number = 20) {
    const response = await this.request("GET", `/bitable/v1/apps/${appToken}/tables/${tableId}/records`, null, {
      view_id: viewId,
      page_token: pageToken,
      page_size: pageSize,
    });
    return response.data;
  }

  async createRecords(appToken: string, tableId: string, records: any[]) {
    const response = await this.request("POST", `/bitable/v1/apps/${appToken}/tables/${tableId}/records/batch_create`, {
      records,
    });
    return response.data;
  }

  async updateRecords(appToken: string, tableId: string, records: any[]) {
    const response = await this.request("POST", `/bitable/v1/apps/${appToken}/tables/${tableId}/records/batch_update`, {
      records,
    });
    return response.data;
  }
}

// Initialize Feishu client
const feishuClient = new FeishuClient(FEISHU_APP_ID, FEISHU_APP_SECRET);

// Create Express app
const app = express();
app.use(cors());
app.use(express.json());

// Health check
app.get('/health', (req, res) => {
  res.json({ 
    status: 'healthy', 
    service: 'feishu-mcp-server',
    timestamp: new Date().toISOString()
  });
});

// Root endpoint
app.get('/', (req, res) => {
  res.json({
    name: 'Feishu MCP Server with HTTP',
    version: '1.0.0',
    endpoints: {
      'GET /health': 'Health check',
      'GET /bitables': 'List all bitables',
      'GET /bitables/:appToken': 'Get bitable details',
      'GET /bitables/:appToken/tables': 'List tables',
      'GET /bitables/:appToken/tables/:tableId/records': 'List records',
      'POST /bitables/:appToken/tables/:tableId/records': 'Create records',
      'PUT /bitables/:appToken/tables/:tableId/records': 'Update records'
    }
  });
});

// List bitables
app.get('/bitables', async (req, res) => {
  try {
    const { pageToken, pageSize } = req.query;
    const result = await feishuClient.listBitables(
      pageToken as string,
      pageSize ? parseInt(pageSize as string) : 20
    );
    res.json(result);
  } catch (error: any) {
    res.status(500).json({ 
      error: error.message,
      details: error.response?.data 
    });
  }
});

// Get bitable
app.get('/bitables/:appToken', async (req, res) => {
  try {
    const result = await feishuClient.getBitable(req.params.appToken);
    res.json(result);
  } catch (error: any) {
    res.status(500).json({ 
      error: error.message,
      details: error.response?.data 
    });
  }
});

// List tables
app.get('/bitables/:appToken/tables', async (req, res) => {
  try {
    const { pageToken, pageSize } = req.query;
    const result = await feishuClient.listTables(
      req.params.appToken,
      pageToken as string,
      pageSize ? parseInt(pageSize as string) : 20
    );
    res.json(result);
  } catch (error: any) {
    res.status(500).json({ 
      error: error.message,
      details: error.response?.data 
    });
  }
});

// List records
app.get('/bitables/:appToken/tables/:tableId/records', async (req, res) => {
  try {
    const { viewId, pageToken, pageSize } = req.query;
    const result = await feishuClient.listRecords(
      req.params.appToken,
      req.params.tableId,
      viewId as string,
      pageToken as string,
      pageSize ? parseInt(pageSize as string) : 20
    );
    res.json(result);
  } catch (error: any) {
    res.status(500).json({ 
      error: error.message,
      details: error.response?.data 
    });
  }
});

// Create records
app.post('/bitables/:appToken/tables/:tableId/records', async (req, res) => {
  try {
    const result = await feishuClient.createRecords(
      req.params.appToken,
      req.params.tableId,
      req.body.records
    );
    res.json(result);
  } catch (error: any) {
    res.status(500).json({ 
      error: error.message,
      details: error.response?.data 
    });
  }
});

// Update records
app.put('/bitables/:appToken/tables/:tableId/records', async (req, res) => {
  try {
    const result = await feishuClient.updateRecords(
      req.params.appToken,
      req.params.tableId,
      req.body.records
    );
    res.json(result);
  } catch (error: any) {
    res.status(500).json({ 
      error: error.message,
      details: error.response?.data 
    });
  }
});

// Error handling
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  console.error('Error:', err);
  res.status(500).json({ 
    error: 'Internal server error',
    message: err.message 
  });
});

// Start server
app.listen(PORT, () => {
  console.log(`Feishu MCP HTTP Server running on port ${PORT}`);
  console.log(`Health check: http://localhost:${PORT}/health`);
  console.log(`API docs: http://localhost:${PORT}/`);
});
