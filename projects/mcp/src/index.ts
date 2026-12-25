#!/usr/bin/env node
import process from 'node:process'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { loadMcpConfig } from './config.js'
import { createBlogMcpServer } from './server.js'

/**
 * 启动基于 stdio 传输的个人博客 MCP Server
 * 注意：MCP stdio 协议占用 stdout 传输 JSON-RPC，所有运行日志必须输出到 stderr
 * @returns {Promise<void>} 无
 */
async function main(): Promise<void> {
  const config = loadMcpConfig()
  const server = createBlogMcpServer(config)
  const transport = new StdioServerTransport()

  await server.connect(transport)
  console.error(`[blog-mcp] started (mode=${config.mode}, apiBaseUrl=${config.apiBaseUrl})`)
}

main().catch((error) => {
  console.error('[blog-mcp] fatal error:', error)
  process.exit(1)
})
