import type { Field, Scenario } from '../core/types'

export const controls: Field[] = [
  {
    "key": "outW",
    "label": "输出宽比例",
    "type": "number",
    "min": 1,
    "max": 64,
    "step": 1,
    "unit": ""
  },
  {
    "key": "outH",
    "label": "输出高比例",
    "type": "number",
    "min": 1,
    "max": 64,
    "step": 1,
    "unit": ""
  },
  {
    "key": "ax",
    "label": "横向锚点",
    "type": "number",
    "min": 0,
    "max": 100,
    "step": 1,
    "unit": "%"
  },
  {
    "key": "ay",
    "label": "纵向锚点",
    "type": "number",
    "min": 0,
    "max": 100,
    "step": 1,
    "unit": "%"
  },
  {
    "key": "minimum",
    "label": "最小框覆盖率",
    "type": "number",
    "min": 25,
    "max": 100,
    "step": 1,
    "unit": "%"
  }
]

export const scenarios: Scenario[] = [
  {
    "name": "方形客户稿",
    "description": "居中裁为 1:1。",
    "values": {
      "outW": 1,
      "outH": 1,
      "ax": 50,
      "ay": 50,
      "minimum": 99
    }
  },
  {
    "name": "样册窄版",
    "description": "以 2:3 取景并复核边缘。",
    "values": {
      "outW": 2,
      "outH": 3,
      "ax": 50,
      "ay": 50,
      "minimum": 99
    }
  },
  {
    "name": "留左竖版",
    "description": "向左优先，检查偏位对象。",
    "values": {
      "outW": 3,
      "outH": 4,
      "ax": 20,
      "ay": 55,
      "minimum": 95
    }
  }
]
