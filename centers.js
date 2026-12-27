const centers = [
  {
    "region": "北京",
    "city": "北京",
    "name": "北京大学人民医院",
    "url": "https://english.pkuph.cn/ClinicalDepartments_detail/299.html",
    "x": 8,
    "y": 3
  },
  {
    "region": "天津",
    "city": "天津",
    "name": "天津医科大学总医院",
    "url": "https://www.tjmugh.com.cn/lcks/pfk/ksjs/index.shtml",
    "x": 9,
    "y": 3
  },
  {
    "region": "河北",
    "city": "石家庄",
    "name": "河北医科大学第四医院",
    "url": "https://www.hbydsy.com/ksjs/ksdh/wkxt/pfk.htm",
    "x": 8,
    "y": 4
  },
  {
    "region": "山西",
    "city": "太原",
    "name": "山西省人民医院",
    "url": "https://www.dayi.org.cn/hospital/1090",
    "x": 7,
    "y": 4
  },
  {
    "region": "内蒙古",
    "city": "呼和浩特",
    "name": "内蒙古自治区人民医院",
    "url": "https://www.nmgyy.cn/ksjs/info/48.html",
    "x": 7,
    "y": 3
  },
  {
    "region": "辽宁",
    "city": "沈阳",
    "name": "中国医科大学附属第一医院",
    "url": "https://www.dayi.org.cn/hospital/1030543",
    "x": 10,
    "y": 3
  },
  {
    "region": "吉林",
    "city": "长春",
    "name": "吉林大学第一医院",
    "url": "https://ks.jdyy.cn/index.php?a=index&c=Lists&m=home&tid=2717",
    "x": 11,
    "y": 2
  },
  {
    "region": "黑龙江",
    "city": "哈尔滨",
    "name": "哈尔滨医科大学附属第二医院",
    "url": "https://www.hrbmush.edu.cn/ksjs/fssks1/pfxbk/pfxbk.htm",
    "x": 11,
    "y": 1
  },
  {
    "region": "上海",
    "city": "上海",
    "name": "复旦大学附属华山医院",
    "url": "https://www.huashan.org.cn/info/4871/217181.htm",
    "x": 11,
    "y": 6
  },
  {
    "region": "江苏",
    "city": "南京",
    "name": "中国医学科学院皮肤病医院",
    "url": "https://m.dayi.org.cn/hospital/1133162",
    "x": 10,
    "y": 5
  },
  {
    "region": "浙江",
    "city": "杭州",
    "name": "杭州市第三人民医院",
    "url": "https://www.hz3yy.com/tszlInfoTwo/94",
    "x": 10,
    "y": 7
  },
  {
    "region": "安徽",
    "city": "合肥",
    "name": "安徽医科大学第一附属医院",
    "url": "https://www.ayfy.com/info/1243/13327.htm",
    "x": 9,
    "y": 6
  },
  {
    "region": "福建",
    "city": "福州",
    "name": "福建医科大学附属第一医院",
    "url": "https://www.fyyy.com/cms/sitemanage/index.shtml?siteId=900595123276930003",
    "x": 10,
    "y": 8
  },
  {
    "region": "江西",
    "city": "南昌",
    "name": "江西省皮肤病专科医院",
    "url": "https://s.dayi.org.cn/mip/s/hospital/2825.html",
    "x": 9,
    "y": 7
  },
  {
    "region": "山东",
    "city": "济南",
    "name": "山东大学齐鲁医院",
    "url": "https://www.qiluhospital.com/list-400-1.html",
    "x": 9,
    "y": 4
  },
  {
    "region": "河南",
    "city": "郑州",
    "name": "郑州大学第一附属医院",
    "url": "https://www.dayi.org.cn/hospital/3537",
    "x": 8,
    "y": 5
  },
  {
    "region": "湖北",
    "city": "武汉",
    "name": "华中科技大学同济医学院附属协和医院",
    "url": "https://www.whuh.com/info/1388/13664.htm",
    "x": 8,
    "y": 6
  },
  {
    "region": "湖南",
    "city": "长沙",
    "name": "中南大学湘雅医院",
    "url": "https://www.dayi.org.cn/hospital/1125309",
    "x": 8,
    "y": 7
  },
  {
    "region": "广东",
    "city": "广州",
    "name": "中山大学附属第一医院",
    "url": "https://www.fahsysu.org.cn/node/548",
    "x": 8,
    "y": 8
  },
  {
    "region": "广西",
    "city": "南宁",
    "name": "广西医科大学第一附属医院",
    "url": "https://www.gxmuyfy.cn/departQtlcks/departpfxbk.html",
    "x": 7,
    "y": 8
  },
  {
    "region": "海南",
    "city": "海口",
    "name": "海南省人民医院",
    "url": "https://www.phhp.com.cn/info/1134/123640.htm",
    "x": 7,
    "y": 9
  },
  {
    "region": "重庆",
    "city": "重庆",
    "name": "重庆医科大学附属第一医院",
    "url": "https://www.dayi.org.cn/hospital/1130259",
    "x": 6,
    "y": 6
  },
  {
    "region": "四川",
    "city": "成都",
    "name": "四川大学华西医院",
    "url": "https://www.wchscu.cn/department_pfxbk.html",
    "x": 5,
    "y": 6
  },
  {
    "region": "贵州",
    "city": "贵阳",
    "name": "贵州省人民医院",
    "url": "https://www.dayi.org.cn/hospital/1127141",
    "x": 6,
    "y": 7
  },
  {
    "region": "云南",
    "city": "昆明",
    "name": "昆明医科大学第一附属医院",
    "url": "https://www.dayi.org.cn/hospital/1127502",
    "x": 5,
    "y": 8
  },
  {
    "region": "西藏",
    "city": "拉萨",
    "name": "西藏自治区人民医院",
    "url": "https://wlt.xizang.gov.cn/ztzl_69/tuanjie/202207/t20220705_312861.html",
    "x": 2,
    "y": 6
  },
  {
    "region": "陕西",
    "city": "西安",
    "name": "西安交通大学第二附属医院",
    "url": "https://www.dayi.org.cn/hospital/1143427",
    "x": 6,
    "y": 5
  },
  {
    "region": "甘肃",
    "city": "兰州",
    "name": "甘肃省人民医院",
    "url": "https://www.dayi.org.cn/hospital/1127140",
    "x": 5,
    "y": 5
  },
  {
    "region": "青海",
    "city": "西宁",
    "name": "青海省人民医院",
    "url": "https://s.dayi.org.cn/mip/s/hospital/1126834.html",
    "x": 4,
    "y": 5
  },
  {
    "region": "宁夏",
    "city": "银川",
    "name": "宁夏医科大学总医院",
    "url": "https://www.nyfy.com.cn/department_details_g7yU_205/detail/285.html",
    "x": 5,
    "y": 4
  },
  {
    "region": "新疆",
    "city": "乌鲁木齐",
    "name": "新疆维吾尔自治区人民医院",
    "url": "https://www.xjrmyy.com/patient/deptDetail?id=2972&section=departments",
    "x": 2,
    "y": 3
  }
]
