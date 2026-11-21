// vitest 配置：只跑 tests/ 下的测试。
// 十二条判据不经过这里——它们是 `node skill/xxx.mjs` 直跑的零依赖脚本。
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.mjs'],
    reporters: ['default'],
  },
});
