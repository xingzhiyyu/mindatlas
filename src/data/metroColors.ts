import type { CityId, Locale } from '../types';

export interface MetroLineStyle {
  id: string;
  color: string;
  label: Record<Locale, string>;
  match: RegExp;
}

/**
 * Official metro/subway line colors for Hong Kong, Beijing, Shanghai, Tokyo, and Osaka,
 * matched against real OpenStreetMap railway feature names.
 */
export const CITY_METRO_LINES: Record<CityId, MetroLineStyle[]> = {
  'hong-kong': [
    { id: 'isl', color: '#0071CE', label: { 'zh-CN': '港岛线', 'zh-HK': '港島綫', en: 'Island', ja: '港島線' }, match: /Island Line(?!.*South)|港島/i },
    { id: 'twl', color: '#E2231A', label: { 'zh-CN': '荃湾线', 'zh-HK': '荃灣綫', en: 'Tsuen Wan', ja: '荃湾線' }, match: /Tsuen Wan|荃灣|荃湾/i },
    { id: 'ktl', color: '#00AB4E', label: { 'zh-CN': '观塘线', 'zh-HK': '觀塘綫', en: 'Kwun Tong', ja: '観塘線' }, match: /Kwun Tong|觀塘|观塘/i },
    { id: 'tkl', color: '#7D499D', label: { 'zh-CN': '将军澳线', 'zh-HK': '將軍澳綫', en: 'Tseung Kwan O', ja: '将軍澳線' }, match: /Tseung Kwan O|將軍澳|将军澳/i },
    { id: 'tcl', color: '#F38B00', label: { 'zh-CN': '东涌线', 'zh-HK': '東涌綫', en: 'Tung Chung', ja: '東涌線' }, match: /Tung Chung|東涌|东涌/i },
    { id: 'ael', color: '#00888A', label: { 'zh-CN': '机场快线', 'zh-HK': '機場快綫', en: 'Airport Exp.', ja: 'エアポート' }, match: /Airport Express|Lantau and Airport|機場快/i },
    { id: 'eal', color: '#5EB6E4', label: { 'zh-CN': '东铁线', 'zh-HK': '東鐵綫', en: 'East Rail', ja: '東鉄線' }, match: /East Rail|東鐵|东铁/i },
    { id: 'tml', color: '#9A3B26', label: { 'zh-CN': '屯马线', 'zh-HK': '屯馬綫', en: 'Tuen Ma', ja: '屯馬線' }, match: /Tuen Ma|屯馬|屯马/i },
    { id: 'sil', color: '#B5BD00', label: { 'zh-CN': '南港岛线', 'zh-HK': '南港島綫', en: 'South Island', ja: '南港島線' }, match: /South Island|南港島/i },
    { id: 'drl', color: '#EB6EA5', label: { 'zh-CN': '迪士尼线', 'zh-HK': '迪士尼綫', en: 'Disneyland', ja: 'ディズニー' }, match: /Disneyland|迪士尼/i },
  ],

  beijing: [
    { id: 'bj1', color: '#A4343A', label: { 'zh-CN': '1号线/八通', 'zh-HK': '1號線/八通', en: 'Line 1/Batong', ja: '1号線・八通' }, match: /(?:Line\s*1\b|(?<!\d)1号线|八通线)/i },
    { id: 'bj2', color: '#004B87', label: { 'zh-CN': '2号线', 'zh-HK': '2號線', en: 'Line 2', ja: '2号線' }, match: /(?:Line\s*2\b|(?<!\d)2号线)/i },
    { id: 'bj4', color: '#008C95', label: { 'zh-CN': '4号线/大兴', 'zh-HK': '4號線/大興', en: 'Line 4/Daxing', ja: '4号線・大興' }, match: /(?:Line\s*4\b|(?<!\d)4号线|大兴线)/i },
    { id: 'bj5', color: '#AA0061', label: { 'zh-CN': '5号线', 'zh-HK': '5號線', en: 'Line 5', ja: '5号線' }, match: /(?:Line\s*5\b|(?<!\d)5号线)/i },
    { id: 'bj6', color: '#B58500', label: { 'zh-CN': '6号线', 'zh-HK': '6號線', en: 'Line 6', ja: '6号線' }, match: /(?:Line\s*6\b|(?<!\d)6号线)/i },
    { id: 'bj7', color: '#E8A86B', label: { 'zh-CN': '7号线', 'zh-HK': '7號線', en: 'Line 7', ja: '7号線' }, match: /(?:Line\s*7\b|(?<!\d)7号线)/i },
    { id: 'bj8', color: '#009B77', label: { 'zh-CN': '8号线', 'zh-HK': '8號線', en: 'Line 8', ja: '8号線' }, match: /(?:Line\s*8\b|(?<!\d)8号线)/i },
    { id: 'bj10', color: '#0092BC', label: { 'zh-CN': '10号线', 'zh-HK': '10號線', en: 'Line 10', ja: '10号線' }, match: /(?:Line\s*10\b|10号线)/i },
    { id: 'bj12', color: '#9C5C3E', label: { 'zh-CN': '12号线', 'zh-HK': '12號線', en: 'Line 12', ja: '12号線' }, match: /(?:Line\s*12\b|12号线)/i },
    { id: 'bj13', color: '#E2B007', label: { 'zh-CN': '13号线', 'zh-HK': '13號線', en: 'Line 13', ja: '13号線' }, match: /(?:Line\s*13\b|13号线)/i },
    { id: 'bj14', color: '#CA9A8E', label: { 'zh-CN': '14号线', 'zh-HK': '14號線', en: 'Line 14', ja: '14号線' }, match: /(?:Line\s*14\b|14号线)/i },
    { id: 'bj15', color: '#653279', label: { 'zh-CN': '15号线', 'zh-HK': '15號線', en: 'Line 15', ja: '15号線' }, match: /(?:Line\s*15\b|15号线)/i },
    { id: 'bj16', color: '#6BA539', label: { 'zh-CN': '16号线', 'zh-HK': '16號線', en: 'Line 16', ja: '16号線' }, match: /(?:Line\s*16\b|16号线)/i },
    { id: 'bj17', color: '#00A9A9', label: { 'zh-CN': '17号线', 'zh-HK': '17號線', en: 'Line 17', ja: '17号線' }, match: /(?:Line\s*17\b|17号线)/i },
    { id: 'bj19', color: '#D3A3C7', label: { 'zh-CN': '19号线', 'zh-HK': '19號線', en: 'Line 19', ja: '19号線' }, match: /(?:Line\s*19\b|19号线)/i },
    { id: 'bjcp', color: '#D986BA', label: { 'zh-CN': '昌平线', 'zh-HK': '昌平線', en: 'Changping', ja: '昌平線' }, match: /昌平|Changping/i },
    { id: 'bjyz', color: '#D0006F', label: { 'zh-CN': '亦庄线', 'zh-HK': '亦莊線', en: 'Yizhuang', ja: '亦荘線' }, match: /亦庄|Yizhuang/i },
    { id: 'bjfs', color: '#D86018', label: { 'zh-CN': '房山线', 'zh-HK': '房山線', en: 'Fangshan', ja: '房山線' }, match: /房山|Fangshan/i },
    { id: 'bjae', color: '#8A84B8', label: { 'zh-CN': '首都机场线', 'zh-HK': '首都機場線', en: 'Airport Exp.', ja: '空港線' }, match: /Airport Express|首都机场/i },
  ],

  shanghai: [
    { id: 'sh1', color: '#E4002B', label: { 'zh-CN': '1号线', 'zh-HK': '1號線', en: 'Line 1', ja: '1号線' }, match: /(?:Line\s*1\b|(?<!\d)1号线)/i },
    { id: 'sh2', color: '#8CC63F', label: { 'zh-CN': '2号线', 'zh-HK': '2號線', en: 'Line 2', ja: '2号線' }, match: /(?:Line\s*2\b|(?<!\d)2号线)/i },
    { id: 'sh3', color: '#F6C800', label: { 'zh-CN': '3号线', 'zh-HK': '3號線', en: 'Line 3', ja: '3号線' }, match: /(?:Line\s*3(?:\b|\/)|(?<!\d)3号线)/i },
    { id: 'sh4', color: '#5F259F', label: { 'zh-CN': '4号线', 'zh-HK': '4號線', en: 'Line 4', ja: '4号線' }, match: /(?:Line\s*4\b|(?<!\d)4号线)/i },
    { id: 'sh5', color: '#944D9A', label: { 'zh-CN': '5号线', 'zh-HK': '5號線', en: 'Line 5', ja: '5号線' }, match: /(?:Line\s*5\b|(?<!\d)5号线)/i },
    { id: 'sh6', color: '#D4006A', label: { 'zh-CN': '6号线', 'zh-HK': '6號線', en: 'Line 6', ja: '6号線' }, match: /(?:Line\s*6\b|(?<!\d)6号线)/i },
    { id: 'sh7', color: '#FF6900', label: { 'zh-CN': '7号线', 'zh-HK': '7號線', en: 'Line 7', ja: '7号線' }, match: /(?:Line\s*7\b|(?<!\d)7号线|七号线)/i },
    { id: 'sh8', color: '#009FDF', label: { 'zh-CN': '8号线', 'zh-HK': '8號線', en: 'Line 8', ja: '8号線' }, match: /(?:Line\s*8\b|(?<!\d)8号线)/i },
    { id: 'sh9', color: '#71C5E8', label: { 'zh-CN': '9号线', 'zh-HK': '9號線', en: 'Line 9', ja: '9号線' }, match: /(?:Line\s*9\b|(?<!\d)9号线)/i },
    { id: 'sh10', color: '#C1A7E2', label: { 'zh-CN': '10号线', 'zh-HK': '10號線', en: 'Line 10', ja: '10号線' }, match: /(?:Line\s*10\b|10号线)/i },
    { id: 'sh11', color: '#76232F', label: { 'zh-CN': '11号线', 'zh-HK': '11號線', en: 'Line 11', ja: '11号線' }, match: /(?:Line\s*11\b|11号线)/i },
    { id: 'sh12', color: '#007A53', label: { 'zh-CN': '12号线', 'zh-HK': '12號線', en: 'Line 12', ja: '12号線' }, match: /(?:Line\s*12\b|12号线)/i },
    { id: 'sh13', color: '#EF95CF', label: { 'zh-CN': '13号线', 'zh-HK': '13號線', en: 'Line 13', ja: '13号線' }, match: /(?:Line\s*13\b|13号线)/i },
    { id: 'sh14', color: '#827A04', label: { 'zh-CN': '14号线', 'zh-HK': '14號線', en: 'Line 14', ja: '14号線' }, match: /(?:Line\s*14\b|14号线)/i },
    { id: 'sh15', color: '#BCA886', label: { 'zh-CN': '15号线', 'zh-HK': '15號線', en: 'Line 15', ja: '15号線' }, match: /(?:Line\s*15\b|15号线)/i },
    { id: 'sh16', color: '#2CD5C4', label: { 'zh-CN': '16号线', 'zh-HK': '16號線', en: 'Line 16', ja: '16号線' }, match: /(?:Line\s*16\b|16号线)/i },
    { id: 'sh17', color: '#BC796F', label: { 'zh-CN': '17号线', 'zh-HK': '17號線', en: 'Line 17', ja: '17号線' }, match: /(?:Line\s*17\b|17号线)/i },
    { id: 'sh18', color: '#C49A6C', label: { 'zh-CN': '18号线', 'zh-HK': '18號線', en: 'Line 18', ja: '18号線' }, match: /(?:Line\s*18\b|18号线)/i },
  ],

  tokyo: [
    { id: 'ty-g', color: '#F39700', label: { 'zh-CN': '银座线', 'zh-HK': '銀座線', en: 'Ginza', ja: '銀座線' }, match: /Ginza|銀座/i },
    { id: 'ty-m', color: '#E60012', label: { 'zh-CN': '丸之内线', 'zh-HK': '丸之內線', en: 'Marunouchi', ja: '丸ノ内線' }, match: /Marunouchi|丸ノ内/i },
    { id: 'ty-h', color: '#8F8F8F', label: { 'zh-CN': '日比谷线', 'zh-HK': '日比谷線', en: 'Hibiya', ja: '日比谷線' }, match: /Hibiya|日比谷/i },
    { id: 'ty-t', color: '#009BBF', label: { 'zh-CN': '东西线', 'zh-HK': '東西線', en: 'Tozai', ja: '東西線' }, match: /T[oō]zai|東西/i },
    { id: 'ty-c', color: '#009944', label: { 'zh-CN': '千代田线', 'zh-HK': '千代田線', en: 'Chiyoda', ja: '千代田線' }, match: /Chiyoda|千代田/i },
    { id: 'ty-y', color: '#C1A470', label: { 'zh-CN': '有乐町线', 'zh-HK': '有樂町線', en: 'Yurakucho', ja: '有楽町線' }, match: /Y[uū]rakuch[oō]|有楽町/i },
    { id: 'ty-z', color: '#8F76D6', label: { 'zh-CN': '半藏门线', 'zh-HK': '半藏門線', en: 'Hanzomon', ja: '半蔵門線' }, match: /Hanz[oō]mon|半蔵門/i },
    { id: 'ty-n', color: '#00ADA9', label: { 'zh-CN': '南北线', 'zh-HK': '南北線', en: 'Namboku', ja: '南北線' }, match: /Namboku|南北/i },
    { id: 'ty-f', color: '#9C5E31', label: { 'zh-CN': '副都心线', 'zh-HK': '副都心線', en: 'Fukutoshin', ja: '副都心線' }, match: /Fukutoshin|副都心/i },
    { id: 'ty-a', color: '#E85298', label: { 'zh-CN': '浅草线', 'zh-HK': '淺草線', en: 'Asakusa', ja: '浅草線' }, match: /Asakusa|浅草/i },
    { id: 'ty-i', color: '#006AB8', label: { 'zh-CN': '三田线', 'zh-HK': '三田線', en: 'Mita', ja: '三田線' }, match: /Mita|三田/i },
    { id: 'ty-s', color: '#6CBB5A', label: { 'zh-CN': '新宿线', 'zh-HK': '新宿線', en: 'Shinjuku', ja: '新宿線' }, match: /Shinjuku|新宿/i },
    { id: 'ty-e', color: '#B6007A', label: { 'zh-CN': '大江户线', 'zh-HK': '大江戶線', en: 'Oedo', ja: '大江戸線' }, match: /[OŌ]edo|大江戸/i },
  ],

  osaka: [
    { id: 'os-m', color: '#E5171F', label: { 'zh-CN': '御堂筋线', 'zh-HK': '御堂筋線', en: 'Midosuji', ja: '御堂筋線' }, match: /Mid[oō]suji|御堂筋|Namboku/i },
    { id: 'os-t', color: '#522886', label: { 'zh-CN': '谷町线', 'zh-HK': '谷町線', en: 'Tanimachi', ja: '谷町線' }, match: /Tanimachi|谷町/i },
    { id: 'os-y', color: '#0078BA', label: { 'zh-CN': '四桥线', 'zh-HK': '四橋線', en: 'Yotsubashi', ja: '四つ橋線' }, match: /Yotsubashi|四つ橋/i },
    { id: 'os-c', color: '#019A66', label: { 'zh-CN': '中央线', 'zh-HK': '中央線', en: 'Chuo', ja: '中央線' }, match: /Ch[uū][oō]|中央|Keihanna/i },
    { id: 'os-s', color: '#E44D93', label: { 'zh-CN': '千日前线', 'zh-HK': '千日前線', en: 'Sennichimae', ja: '千日前線' }, match: /Sen(?:ni)?chimae|千日前/i },
    { id: 'os-k', color: '#814721', label: { 'zh-CN': '堺筋线', 'zh-HK': '堺筋線', en: 'Sakaisuji', ja: '堺筋線' }, match: /Sakaisuji|堺筋/i },
    { id: 'os-n', color: '#A9CC51', label: { 'zh-CN': '长堀鹤见绿地线', 'zh-HK': '長堀鶴見綠地線', en: 'Nagahori', ja: '長堀鶴見緑地線' }, match: /長堀鶴見緑地|Nagahori/i },
    { id: 'os-i', color: '#EE7B1A', label: { 'zh-CN': '今里筋线', 'zh-HK': '今里筋線', en: 'Imazatosuji', ja: '今里筋線' }, match: /今里筋|Imazatosuji/i },
  ],

  guangzhou: [
    { id: 'gz1', color: '#F3D03E', label: { 'zh-CN': '1号线', 'zh-HK': '1號線', en: 'Line 1', ja: '1号線' }, match: /(?:Line\s*1\b|(?<!\d)1号线)/i },
    { id: 'gz2', color: '#00629B', label: { 'zh-CN': '2号线', 'zh-HK': '2號線', en: 'Line 2', ja: '2号線' }, match: /(?:Line\s*2\b|(?<!\d)2号线)/i },
    { id: 'gz3', color: '#ECA154', label: { 'zh-CN': '3号线', 'zh-HK': '3號線', en: 'Line 3', ja: '3号線' }, match: /(?:Line\s*3\b|(?<!\d)3号线)/i },
    { id: 'gz4', color: '#00843D', label: { 'zh-CN': '4号线', 'zh-HK': '4號線', en: 'Line 4', ja: '4号線' }, match: /(?:Line\s*4\b|(?<!\d)4号线)/i },
    { id: 'gz5', color: '#C5003E', label: { 'zh-CN': '5号线', 'zh-HK': '5號線', en: 'Line 5', ja: '5号線' }, match: /(?:Line\s*5\b|(?<!\d)5号线)/i },
    { id: 'gz6', color: '#80225F', label: { 'zh-CN': '6号线', 'zh-HK': '6號線', en: 'Line 6', ja: '6号線' }, match: /(?:Line\s*6\b|(?<!\d)6号线)/i },
    { id: 'gz7', color: '#97D700', label: { 'zh-CN': '7号线', 'zh-HK': '7號線', en: 'Line 7', ja: '7号線' }, match: /(?:Line\s*7\b|(?<!\d)7号线)/i },
    { id: 'gz8', color: '#008C95', label: { 'zh-CN': '8号线', 'zh-HK': '8號線', en: 'Line 8', ja: '8号線' }, match: /(?:Line\s*8\b|(?<!\d)8号线)/i },
    { id: 'gz10', color: '#7389B2', label: { 'zh-CN': '10号线', 'zh-HK': '10號線', en: 'Line 10', ja: '10号線' }, match: /(?:Line\s*10\b|10号线)/i },
    { id: 'gz11', color: '#C48A3B', label: { 'zh-CN': '11号线', 'zh-HK': '11號線', en: 'Line 11', ja: '11号線' }, match: /(?:Line\s*11\b|11号线)/i },
    { id: 'gz12', color: '#435428', label: { 'zh-CN': '12号线', 'zh-HK': '12號線', en: 'Line 12', ja: '12号線' }, match: /(?:Line\s*12\b|12号线)/i },
    { id: 'gz13', color: '#8E8C13', label: { 'zh-CN': '13号线', 'zh-HK': '13號線', en: 'Line 13', ja: '13号線' }, match: /(?:Line\s*13\b|13号线)/i },
    { id: 'gz14', color: '#81312F', label: { 'zh-CN': '14号线', 'zh-HK': '14號線', en: 'Line 14', ja: '14号線' }, match: /(?:Line\s*14\b|14号线)/i },
    { id: 'gz18', color: '#0047BA', label: { 'zh-CN': '18号线', 'zh-HK': '18號線', en: 'Line 18', ja: '18号線' }, match: /(?:Line\s*18\b|18号线)/i },
    { id: 'gz21', color: '#201747', label: { 'zh-CN': '21号线', 'zh-HK': '21號線', en: 'Line 21', ja: '21号線' }, match: /(?:Line\s*21\b|21号线)/i },
    { id: 'gz22', color: '#CD5228', label: { 'zh-CN': '22号线', 'zh-HK': '22號線', en: 'Line 22', ja: '22号線' }, match: /(?:Line\s*22\b|22号线)/i },
    { id: 'gzgf', color: '#C4D600', label: { 'zh-CN': '广佛线', 'zh-HK': '廣佛線', en: 'Guangfo', ja: '広仏線' }, match: /Guangfo|广佛|廣佛/i },
    { id: 'gzapm', color: '#00B5E2', label: { 'zh-CN': 'APM线', 'zh-HK': 'APM線', en: 'APM', ja: 'APM線' }, match: /\bAPM\b/i },
  ],

  shenzhen: [
    { id: 'sz1', color: '#00B140', label: { 'zh-CN': '1号线', 'zh-HK': '1號線', en: 'Line 1', ja: '1号線' }, match: /(?:Line\s*1\b|(?<!\d)1号线)/i },
    { id: 'sz2', color: '#DB701E', label: { 'zh-CN': '2/8号线', 'zh-HK': '2/8號線', en: 'Line 2/8', ja: '2・8号線' }, match: /(?:Line\s*[28]\b|(?<!\d)[28]号线)/i },
    { id: 'sz3', color: '#00A9E0', label: { 'zh-CN': '3号线', 'zh-HK': '3號線', en: 'Line 3', ja: '3号線' }, match: /(?:Line\s*3\b|(?<!\d)3号线)/i },
    { id: 'sz4', color: '#DA291C', label: { 'zh-CN': '4号线', 'zh-HK': '4號線', en: 'Line 4', ja: '4号線' }, match: /(?:Line\s*4\b|(?<!\d)4号线)/i },
    { id: 'sz5', color: '#A05EB5', label: { 'zh-CN': '5号线', 'zh-HK': '5號線', en: 'Line 5', ja: '5号線' }, match: /(?:Line\s*5\b|(?<!\d)5号线)/i },
    { id: 'sz6', color: '#00C7B1', label: { 'zh-CN': '6号线', 'zh-HK': '6號線', en: 'Line 6', ja: '6号線' }, match: /(?:Line\s*6\b|(?<!\d)6号线)/i },
    { id: 'sz7', color: '#0033A0', label: { 'zh-CN': '7号线', 'zh-HK': '7號線', en: 'Line 7', ja: '7号線' }, match: /(?:Line\s*7\b|(?<!\d)7号线)/i },
    { id: 'sz9', color: '#84655C', label: { 'zh-CN': '9号线', 'zh-HK': '9號線', en: 'Line 9', ja: '9号線' }, match: /(?:Line\s*9\b|(?<!\d)9号线)/i },
    { id: 'sz10', color: '#F67599', label: { 'zh-CN': '10号线', 'zh-HK': '10號線', en: 'Line 10', ja: '10号線' }, match: /(?:Line\s*10\b|10号线)/i },
    { id: 'sz11', color: '#6A1D44', label: { 'zh-CN': '11号线', 'zh-HK': '11號線', en: 'Line 11', ja: '11号線' }, match: /(?:Line\s*11\b|11号线)/i },
    { id: 'sz12', color: '#A192B2', label: { 'zh-CN': '12号线', 'zh-HK': '12號線', en: 'Line 12', ja: '12号線' }, match: /(?:Line\s*12\b|12号线)/i },
    { id: 'sz13', color: '#DE7C00', label: { 'zh-CN': '13号线', 'zh-HK': '13號線', en: 'Line 13', ja: '13号線' }, match: /(?:Line\s*13\b|13号线)/i },
    { id: 'sz14', color: '#E1C13E', label: { 'zh-CN': '14号线', 'zh-HK': '14號線', en: 'Line 14', ja: '14号線' }, match: /(?:Line\s*14\b|14号线)/i },
    { id: 'sz16', color: '#1E22AA', label: { 'zh-CN': '16号线', 'zh-HK': '16號線', en: 'Line 16', ja: '16号線' }, match: /(?:Line\s*16\b|16号线)/i },
  ],

  chengdu: [
    { id: 'cd1', color: '#10069F', label: { 'zh-CN': '1号线', 'zh-HK': '1號線', en: 'Line 1', ja: '1号線' }, match: /(?:Line\s*1\b|(?<!\d)1号线)/i },
    { id: 'cd2', color: '#FF5C39', label: { 'zh-CN': '2号线', 'zh-HK': '2號線', en: 'Line 2', ja: '2号線' }, match: /(?:Line\s*2\b|(?<!\d)2号线)/i },
    { id: 'cd3', color: '#D9027D', label: { 'zh-CN': '3号线', 'zh-HK': '3號線', en: 'Line 3', ja: '3号線' }, match: /(?:Line\s*3\b|(?<!\d)3号线)/i },
    { id: 'cd4', color: '#00AB59', label: { 'zh-CN': '4号线', 'zh-HK': '4號線', en: 'Line 4', ja: '4号線' }, match: /(?:Line\s*4\b|(?<!\d)4号线)/i },
    { id: 'cd5', color: '#BB29BB', label: { 'zh-CN': '5号线', 'zh-HK': '5號線', en: 'Line 5', ja: '5号線' }, match: /(?:Line\s*5\b|(?<!\d)5号线)/i },
    { id: 'cd6', color: '#B36924', label: { 'zh-CN': '6号线', 'zh-HK': '6號線', en: 'Line 6', ja: '6号線' }, match: /(?:Line\s*6\b|(?<!\d)6号线)/i },
    { id: 'cd7', color: '#59CBE8', label: { 'zh-CN': '7号线', 'zh-HK': '7號線', en: 'Line 7', ja: '7号線' }, match: /(?:Line\s*7\b|(?<!\d)7号线)/i },
    { id: 'cd8', color: '#C4D600', label: { 'zh-CN': '8号线', 'zh-HK': '8號線', en: 'Line 8', ja: '8号線' }, match: /(?:Line\s*8\b|(?<!\d)8号线)/i },
    { id: 'cd9', color: '#FFB81C', label: { 'zh-CN': '9号线', 'zh-HK': '9號線', en: 'Line 9', ja: '9号線' }, match: /(?:Line\s*9\b|(?<!\d)9号线)/i },
    { id: 'cd10', color: '#003DA5', label: { 'zh-CN': '10号线', 'zh-HK': '10號線', en: 'Line 10', ja: '10号線' }, match: /(?:Line\s*10\b|10号线)/i },
    { id: 'cd13', color: '#C5A900', label: { 'zh-CN': '13号线', 'zh-HK': '13號線', en: 'Line 13', ja: '13号線' }, match: /(?:Line\s*13\b|13号线)/i },
    { id: 'cd17', color: '#80E0A7', label: { 'zh-CN': '17号线', 'zh-HK': '17號線', en: 'Line 17', ja: '17号線' }, match: /(?:Line\s*17\b|17号线)/i },
    { id: 'cd18', color: '#006272', label: { 'zh-CN': '18号线', 'zh-HK': '18號線', en: 'Line 18', ja: '18号線' }, match: /(?:Line\s*18\b|18号线)/i },
    { id: 'cd19', color: '#89ABE3', label: { 'zh-CN': '19号线', 'zh-HK': '19號線', en: 'Line 19', ja: '19号線' }, match: /(?:Line\s*19\b|19号线)/i },
    { id: 'cd27', color: '#00A3E0', label: { 'zh-CN': '27号线', 'zh-HK': '27號線', en: 'Line 27', ja: '27号線' }, match: /(?:Line\s*27\b|27号线)/i },
    { id: 'cd30', color: '#F63676', label: { 'zh-CN': '30号线', 'zh-HK': '30號線', en: 'Line 30', ja: '30号線' }, match: /(?:Line\s*30\b|30号线)/i },
  ],
};

export function matchMetroLine(cityId: CityId, featureName: string): MetroLineStyle | null {
  if (!featureName) return null;
  const lines = CITY_METRO_LINES[cityId];
  if (!lines) return null;
  for (const line of lines) {
    if (line.match.test(featureName)) return line;
  }
  return null;
}

export function getPresentMetroLines(
  cityId: CityId,
  railways: Array<{ name: string }>,
): MetroLineStyle[] {
  const seen = new Set<string>();
  const out: MetroLineStyle[] = [];
  for (const r of railways) {
    const m = matchMetroLine(cityId, r.name);
    if (m && !seen.has(m.id)) {
      seen.add(m.id);
      out.push(m);
    }
  }
  // Keep canonical city order
  const order = new Map(CITY_METRO_LINES[cityId].map((l, idx) => [l.id, idx]));
  out.sort((a, b) => (order.get(a.id) ?? 99) - (order.get(b.id) ?? 99));
  return out;
}
