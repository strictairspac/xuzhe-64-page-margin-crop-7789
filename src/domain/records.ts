import type { Field, Item } from '../core/types'

export const fields: Field[] = [
  {
    "key": "width",
    "label": "源图宽",
    "type": "number",
    "min": 500,
    "max": 25000,
    "step": 1,
    "unit": "px"
  },
  {
    "key": "height",
    "label": "源图高",
    "type": "number",
    "min": 500,
    "max": 25000,
    "step": 1,
    "unit": "px"
  },
  {
    "key": "left",
    "label": "安全框左",
    "type": "number",
    "min": 0,
    "max": 99,
    "step": 1,
    "unit": "%"
  },
  {
    "key": "top",
    "label": "安全框顶",
    "type": "number",
    "min": 0,
    "max": 99,
    "step": 1,
    "unit": "%"
  },
  {
    "key": "boxW",
    "label": "安全框宽",
    "type": "number",
    "min": 1,
    "max": 100,
    "step": 1,
    "unit": "%"
  },
  {
    "key": "boxH",
    "label": "安全框高",
    "type": "number",
    "min": 1,
    "max": 100,
    "step": 1,
    "unit": "%"
  }
]

export const seedRecords: Item[] = [
  {
    "id": "D01",
    "name": "秋灯合照",
    "group": "六寸印样",
    "values": {
      "width": 4200,
      "height": 3000,
      "left": 25,
      "top": 22,
      "boxW": 49,
      "boxH": 49
    },
    "note": "外缘两位都要入画"
  },
  {
    "id": "D02",
    "name": "河岸双人照",
    "group": "六寸印样",
    "values": {
      "width": 4500,
      "height": 3000,
      "left": 23,
      "top": 25,
      "boxW": 50,
      "boxH": 45
    },
    "note": "保持双人肩线"
  },
  {
    "id": "D03",
    "name": "雨伞半身",
    "group": "竖幅人物",
    "values": {
      "width": 3600,
      "height": 4800,
      "left": 30,
      "top": 23,
      "boxW": 39,
      "boxH": 47
    },
    "note": "伞缘需保留"
  },
  {
    "id": "D04",
    "name": "台阶候场",
    "group": "竖幅人物",
    "values": {
      "width": 3900,
      "height": 4600,
      "left": 20,
      "top": 25,
      "boxW": 57,
      "boxH": 45
    },
    "note": "上缘预留题字"
  },
  {
    "id": "D05",
    "name": "老墙侧影",
    "group": "单人样片",
    "values": {
      "width": 4200,
      "height": 3000,
      "left": 36,
      "top": 23,
      "boxW": 21,
      "boxH": 54
    },
    "note": "人物偏中"
  },
  {
    "id": "D06",
    "name": "门框剪影",
    "group": "单人样片",
    "values": {
      "width": 4200,
      "height": 3200,
      "left": 32,
      "top": 25,
      "boxW": 43,
      "boxH": 47
    },
    "note": "保护门框内沿"
  }
]
