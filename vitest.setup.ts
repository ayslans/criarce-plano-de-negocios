import "@testing-library/jest-dom/vitest"
import { cleanup } from "@testing-library/react"
import { afterEach } from "vitest"

afterEach(cleanup)

// Testes nunca tocam o banco real do desenvolvedor; quem precisa de DATABASE_URL a define.
delete process.env.DATABASE_URL
