/**
 * C 端商城公开浏览（5 端点）与购物车（4 端点）强类型手写契约（可随 ext-mall 整体删除）。
 * 所有雪花主外键 ID 一律声明为 string，金额按 string | number 接收并经定点格式化工具处理。
 *
 * @author Ateng
 * @since 2026-12-25
 */

import { request } from './request'
import type { PageQuery, PageResult } from './types'

export type MallBannerLinkType = 'PRODUCT' | 'CATEGORY' | 'NONE'
export type MallProductSort = 'DEFAULT' | 'SALES_DESC' | 'PRICE_ASC' | 'PRICE_DESC'
export type MallSpecMode = 'SINGLE' | 'MULTI'
export type MallDetailBlockType = 'TEXT' | 'IMAGE'
export type DecimalString = string | number

export interface MallPublicBannerVO {
  id: string
  title: string
  imageUrl: string
  linkType: MallBannerLinkType
  linkTarget?: string | null
  sort: number
}

export interface MallPublicCategoryTreeVO {
  id: string
  parentId: string
  categoryName: string
  iconUrl?: string | null
  sort: number
  children: MallPublicCategoryTreeVO[]
}

export interface MallPublicProductCardVO {
  id: string
  spuCode: string
  spuName: string
  subtitle?: string | null
  categoryId: string
  coverUrl: string
  minPrice: DecimalString
  maxPrice: DecimalString
  salesCount: number
  isRecommended: number
}

export interface MallPublicHomeVO {
  banners: MallPublicBannerVO[]
  featuredCategories: MallPublicCategoryTreeVO[]
  recommendedProducts: MallPublicProductCardVO[]
}

export interface MallSpecGroupDTO {
  name: string
  values: string[]
}

export interface MallSpecValueDTO {
  name: string
  value: string
}

/**
 * 纯结构化详情块（严禁富文本 HTML，TEXT 块文本字段为 content）。
 */
export interface MallDetailBlockVO {
  type: MallDetailBlockType
  content?: string | null
  imageKey?: string | null
  imageUrl?: string | null
  caption?: string | null
}

/**
 * 公开实时 SKU（status: 0 正常启用，1 停用）。
 */
export interface MallPublicSkuVO {
  id: string
  skuCode: string
  specLabel: string
  specValues: MallSpecValueDTO[]
  price: DecimalString
  marketPrice?: DecimalString | null
  stock: number
  soldCount: number
  imageUrl?: string | null
  status: number
}

export interface MallPublicProductDetailVO {
  id: string
  spuCode: string
  spuName: string
  subtitle?: string | null
  categoryId: string
  specMode: MallSpecMode
  specSchema: MallSpecGroupDTO[]
  coverUrl: string
  sliderImages: string[]
  detailBlocks: MallDetailBlockVO[]
  minPrice: DecimalString
  maxPrice: DecimalString
  totalStock: number
  salesCount: number
  skus: MallPublicSkuVO[]
}

export interface MallPublicProductPageQuery extends PageQuery {
  keyword?: string
  categoryId?: string
  sort?: MallProductSort
}

/**
 * 购物车行明细（selected 为后端 0 | 1 整数）。
 */
export interface MallCartItemVO {
  id: string
  spuId: string
  skuId: string
  spuName: string
  specLabel: string
  imageUrl: string
  price: DecimalString
  marketPrice?: DecimalString | null
  stock: number
  qty: number
  selected: 0 | 1
  subtotal: DecimalString
  invalid: boolean
  invalidReason?: string | null
}

export interface MallCartVO {
  items: MallCartItemVO[]
  selectedAmount: DecimalString
  selectedQty: number
  totalQty: number
  allSelected: boolean
}

export interface MallCartAddRequest {
  skuId: string
  qty: number
}

export interface MallCartUpdateRequest {
  skuId?: string
  qty?: number
  selected?: 0 | 1
  selectAll?: boolean
}

export interface MallCartDeleteRequest {
  skuIds: string[]
}

function toStringId(value: unknown, fallback = ''): string {
  if (value == null) {
    return fallback
  }
  const text = String(value).trim()
  return text || fallback
}

function normalizeCategoryNode(node: MallPublicCategoryTreeVO): MallPublicCategoryTreeVO {
  return {
    id: toStringId(node.id),
    parentId: toStringId(node.parentId, '0'),
    categoryName: node.categoryName ?? '',
    iconUrl: node.iconUrl ?? '',
    sort: Number(node.sort ?? 0),
    children: Array.isArray(node.children) ? node.children.map(normalizeCategoryNode) : [],
  }
}

function normalizeProductCard(card: MallPublicProductCardVO): MallPublicProductCardVO {
  return {
    ...card,
    id: toStringId(card.id),
    categoryId: toStringId(card.categoryId),
    spuName: card.spuName ?? '',
    coverUrl: card.coverUrl ?? '',
    salesCount: Number(card.salesCount ?? 0),
    isRecommended: Number(card.isRecommended ?? 0),
  }
}

function normalizeSku(sku: MallPublicSkuVO): MallPublicSkuVO {
  return {
    ...sku,
    id: toStringId(sku.id),
    specLabel: sku.specLabel ?? '',
    specValues: Array.isArray(sku.specValues) ? sku.specValues : [],
    stock: Number(sku.stock ?? 0),
    soldCount: Number(sku.soldCount ?? 0),
    status: Number(sku.status ?? 0),
  }
}

function normalizeCart(vo?: MallCartVO | null): MallCartVO {
  const items = Array.isArray(vo?.items)
    ? vo.items.map(item => ({
        ...item,
        id: toStringId(item.id),
        spuId: toStringId(item.spuId),
        skuId: toStringId(item.skuId),
        stock: Number(item.stock ?? 0),
        qty: Number(item.qty ?? 0),
        selected: (Number(item.selected ?? 0) === 1 ? 1 : 0) as 0 | 1,
        invalid: Boolean(item.invalid),
      }))
    : []
  return {
    items,
    selectedAmount: vo?.selectedAmount ?? '0.00',
    selectedQty: Number(vo?.selectedQty ?? 0),
    totalQty: Number(vo?.totalQty ?? 0),
    allSelected: Boolean(vo?.allSelected),
  }
}

function buildQueryString(params: Record<string, string | number | undefined>): string {
  const pairs: string[] = []
  for (const [key, value] of Object.entries(params)) {
    if (value == null || value === '') {
      continue
    }
    pairs.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
  }
  return pairs.length > 0 ? `?${pairs.join('&')}` : ''
}

/**
 * 获取公开商城首页聚合数据（GET /app/mall/public/home）。
 */
export async function getMallHome(): Promise<MallPublicHomeVO> {
  const data = await request<MallPublicHomeVO>({
    url: '/app/mall/public/home',
    method: 'GET',
  })
  return {
    banners: Array.isArray(data?.banners)
      ? data.banners.map(item => ({
          ...item,
          id: toStringId(item.id),
          linkType: item.linkType ?? 'NONE',
          linkTarget: item.linkTarget != null ? toStringId(item.linkTarget, '') : null,
        }))
      : [],
    featuredCategories: Array.isArray(data?.featuredCategories)
      ? data.featuredCategories.map(normalizeCategoryNode)
      : [],
    recommendedProducts: Array.isArray(data?.recommendedProducts)
      ? data.recommendedProducts.map(normalizeProductCard)
      : [],
  }
}

/**
 * 获取启用态两级商品分类树（GET /app/mall/public/categories/tree）。
 */
export async function getMallCategoryTree(): Promise<MallPublicCategoryTreeVO[]> {
  const data = await request<MallPublicCategoryTreeVO[]>({
    url: '/app/mall/public/categories/tree',
    method: 'GET',
  })
  return Array.isArray(data) ? data.map(normalizeCategoryNode) : []
}

/**
 * 分页查询在售公开商品列表（GET /app/mall/public/products/page）。
 */
export async function pageMallProducts(
  query: MallPublicProductPageQuery = {},
): Promise<PageResult<MallPublicProductCardVO>> {
  const qs = buildQueryString({
    current: query.current ?? 1,
    size: query.size ?? 10,
    keyword: query.keyword?.trim(),
    categoryId: query.categoryId?.trim(),
    sort: query.sort ?? 'DEFAULT',
  })
  const data = await request<PageResult<MallPublicProductCardVO>>({
    url: `/app/mall/public/products/page${qs}`,
    method: 'GET',
  })
  const records = Array.isArray(data?.records) ? data.records.map(normalizeProductCard) : []
  return {
    records,
    total: Number(data?.total ?? 0),
    size: Number(data?.size ?? query.size ?? 10),
    current: Number(data?.current ?? query.current ?? 1),
    pages: Number(data?.pages ?? 0),
  }
}

/**
 * 获取商品详情与结构化图文块（GET /app/mall/public/products/{id}）。
 */
export async function getMallProductDetail(id: string): Promise<MallPublicProductDetailVO> {
  const data = await request<MallPublicProductDetailVO>({
    url: `/app/mall/public/products/${encodeURIComponent(id.trim())}`,
    method: 'GET',
  })
  return {
    ...data,
    id: toStringId(data?.id),
    categoryId: toStringId(data?.categoryId),
    specMode: data?.specMode ?? 'SINGLE',
    specSchema: Array.isArray(data?.specSchema) ? data.specSchema : [],
    sliderImages: Array.isArray(data?.sliderImages) ? data.sliderImages : [],
    detailBlocks: Array.isArray(data?.detailBlocks) ? data.detailBlocks : [],
    totalStock: Number(data?.totalStock ?? 0),
    salesCount: Number(data?.salesCount ?? 0),
    skus: Array.isArray(data?.skus) ? data.skus.map(normalizeSku) : [],
  }
}

/**
 * 实时刷新商品启用态 SKU 价格与库存（GET /app/mall/public/products/{id}/skus）。
 */
export async function listMallProductSkus(id: string): Promise<MallPublicSkuVO[]> {
  const data = await request<MallPublicSkuVO[]>({
    url: `/app/mall/public/products/${encodeURIComponent(id.trim())}/skus`,
    method: 'GET',
  })
  return Array.isArray(data) ? data.map(normalizeSku) : []
}

/**
 * 获取当前会员购物车明细与有效勾选汇总（GET /app/mall/cart）。
 */
export async function getMallCart(): Promise<MallCartVO> {
  const data = await request<MallCartVO>({
    url: '/app/mall/cart',
    method: 'GET',
  })
  return normalizeCart(data)
}

/**
 * 添加或累加购物车 SKU（POST /app/mall/cart/items）。
 */
export async function addMallCartItem(payload: MallCartAddRequest): Promise<MallCartVO> {
  const data = await request<MallCartVO>({
    url: '/app/mall/cart/items',
    method: 'POST',
    data: payload,
  })
  return normalizeCart(data)
}

/**
 * 修改单条购物车数量/勾选状态或批量全选（PUT /app/mall/cart/items）。
 */
export async function updateMallCartItems(payload: MallCartUpdateRequest): Promise<MallCartVO> {
  const data = await request<MallCartVO>({
    url: '/app/mall/cart/items',
    method: 'PUT',
    data: payload,
  })
  return normalizeCart(data)
}

/**
 * 批量删除指定 SKU 购物车记录（DELETE /app/mall/cart/items）。
 */
export async function deleteMallCartItems(payload: MallCartDeleteRequest): Promise<MallCartVO> {
  const data = await request<MallCartVO>({
    url: '/app/mall/cart/items',
    method: 'DELETE',
    data: payload,
  })
  return normalizeCart(data)
}

export type MallOrderSource = 'CART' | 'DIRECT_BUY'
export type MallOrderStatus = 'PENDING_PAY' | 'PENDING_SHIP' | 'SHIPPED' | 'COMPLETED' | 'CLOSED'
export type MallOrderAfterSaleStatus = 'NONE' | 'PROCESSING' | 'REFUNDED' | 'CLOSED'
export type PayChannelType = 'WECHAT_PAY' | 'MOCK' | 'ALIPAY'
export type PayTradeScene = 'JSAPI' | 'H5' | 'NATIVE' | 'APP' | 'PC_PAGE'

/**
 * 收货地址视图（本人维护接口返回明文手机号）。
 */
export interface MallAddressVO {
  id: string
  receiverName: string
  receiverPhone: string
  provinceName: string
  provinceCode?: string | null
  cityName: string
  cityCode?: string | null
  districtName: string
  districtCode?: string | null
  detailAddress: string
  isDefault: 0 | 1
}

export interface MallAddressSaveRequest {
  receiverName: string
  receiverPhone: string
  provinceName: string
  provinceCode?: string
  cityName: string
  cityCode?: string
  districtName: string
  districtCode?: string
  detailAddress: string
  isDefault?: 0 | 1
}

export interface MallOrderItemVO {
  id: string
  spuId: string
  skuId: string
  spuName: string
  specLabel: string
  imageKey?: string | null
  imageUrl: string
  unitPrice: DecimalString
  qty: number
  subtotal: DecimalString
}

export interface MallOrderAfterSaleSummaryVO {
  id: string
  afterSaleNo: string
  afterSaleType: string
  status: string
  refundAmount: DecimalString
  createTime: string
}

export interface MallOrderPreviewRequest {
  source: MallOrderSource
  skuId?: string
  qty?: number
}

export interface MallOrderPreviewVO {
  source: MallOrderSource
  items: MallOrderItemVO[]
  goodsAmount: DecimalString
  freightAmount: DecimalString
  payAmount: DecimalString
  totalQty: number
  payAvailable: boolean
  mockPayEnabled: boolean
}

export interface MallOrderCreateRequest {
  source: MallOrderSource
  skuId?: string
  qty?: number
  addressId: string
  expectedPayAmount?: DecimalString
  clientOrderToken?: string
  buyerRemark?: string
}

export interface MallOrderVO {
  id: string
  orderNo: string
  status: MallOrderStatus
  afterSaleStatus: MallOrderAfterSaleStatus
  goodsAmount: DecimalString
  freightAmount: DecimalString
  payAmount: DecimalString
  receiverName: string
  receiverPhone: string
  receiverRegion: string
  receiverAddress: string
  buyerRemark?: string | null
  payOrderNo?: string | null
  payChannel?: string | null
  payTime?: string | null
  expireTime: string
  shipCompany?: string | null
  shipNo?: string | null
  shipTime?: string | null
  receiveTime?: string | null
  closeTime?: string | null
  closeReason?: string | null
  createTime: string
  payAvailable: boolean
  mockPayEnabled: boolean
  items: MallOrderItemVO[]
  latestAfterSale?: MallOrderAfterSaleSummaryVO | null
}

export interface MallOrderPayRequest {
  channel: PayChannelType
  tradeScene?: PayTradeScene
  appId?: string
  returnUrl?: string
}

export interface PayUnifiedOrderResult {
  available: boolean
  payOrderNo?: string | null
  channel?: PayChannelType | null
  tradeScene?: PayTradeScene | null
  merchantCode?: string | null
  status?: string | null
  amount?: DecimalString | null
  qrCode?: string | null
  payUrl?: string | null
  formHtml?: string | null
  orderString?: string | null
  prepayId?: string | null
  jsapiParamsJson?: string | null
  appParamsJson?: string | null
  expireTime?: string | null
}

export interface MallOrderMockPayRequest {
  reason?: string
}

export interface MallMockPayResultVO {
  orderNo: string
  payOrderNo?: string | null
  confirmed: boolean
  orderStatus: MallOrderStatus
  payStatus?: string | null
  message?: string | null
}

function normalizeAddress(addr: MallAddressVO): MallAddressVO {
  return {
    ...addr,
    id: toStringId(addr.id),
    receiverName: addr.receiverName ?? '',
    receiverPhone: addr.receiverPhone ?? '',
    provinceName: addr.provinceName ?? '',
    cityName: addr.cityName ?? '',
    districtName: addr.districtName ?? '',
    detailAddress: addr.detailAddress ?? '',
    isDefault: (Number(addr.isDefault ?? 0) === 1 ? 1 : 0) as 0 | 1,
  }
}

function normalizeOrderItem(item: MallOrderItemVO): MallOrderItemVO {
  return {
    ...item,
    id: toStringId(item.id),
    spuId: toStringId(item.spuId),
    skuId: toStringId(item.skuId),
    qty: Number(item.qty ?? 0),
    imageUrl: item.imageUrl ?? '',
  }
}

function normalizeOrder(order: MallOrderVO): MallOrderVO {
  return {
    ...order,
    id: toStringId(order.id),
    orderNo: order.orderNo ?? '',
    payAvailable: Boolean(order.payAvailable),
    mockPayEnabled: Boolean(order.mockPayEnabled),
    items: Array.isArray(order.items) ? order.items.map(normalizeOrderItem) : [],
    latestAfterSale: order.latestAfterSale
      ? { ...order.latestAfterSale, id: toStringId(order.latestAfterSale.id) }
      : null,
  }
}

/**
 * 获取当前会员收货地址列表（GET /app/mall/addresses）。
 */
export async function listMallAddresses(): Promise<MallAddressVO[]> {
  const data = await request<MallAddressVO[]>({
    url: '/app/mall/addresses',
    method: 'GET',
  })
  return Array.isArray(data) ? data.map(normalizeAddress) : []
}

/**
 * 新增收货地址（POST /app/mall/addresses）。
 */
export async function createMallAddress(payload: MallAddressSaveRequest): Promise<MallAddressVO> {
  const data = await request<MallAddressVO>({
    url: '/app/mall/addresses',
    method: 'POST',
    data: payload,
  })
  return normalizeAddress(data)
}

/**
 * 编辑本人收货地址（PUT /app/mall/addresses/{id}）。
 */
export async function updateMallAddress(
  id: string,
  payload: MallAddressSaveRequest,
): Promise<MallAddressVO> {
  const data = await request<MallAddressVO>({
    url: `/app/mall/addresses/${encodeURIComponent(id.trim())}`,
    method: 'PUT',
    data: payload,
  })
  return normalizeAddress(data)
}

/**
 * 设为默认收货地址（PUT /app/mall/addresses/{id}/default）。
 */
export async function setDefaultMallAddress(id: string): Promise<MallAddressVO> {
  const data = await request<MallAddressVO>({
    url: `/app/mall/addresses/${encodeURIComponent(id.trim())}/default`,
    method: 'PUT',
  })
  return normalizeAddress(data)
}

/**
 * 删除本人收货地址（DELETE /app/mall/addresses/{id}）。
 */
export function deleteMallAddress(id: string): Promise<void> {
  return request<void>({
    url: `/app/mall/addresses/${encodeURIComponent(id.trim())}`,
    method: 'DELETE',
  })
}

/**
 * 结算金额预览（POST /app/mall/orders/preview）。
 */
export async function previewMallOrder(payload: MallOrderPreviewRequest): Promise<MallOrderPreviewVO> {
  const data = await request<MallOrderPreviewVO>({
    url: '/app/mall/orders/preview',
    method: 'POST',
    data: payload,
  })
  return {
    source: data?.source ?? payload.source,
    items: Array.isArray(data?.items) ? data.items.map(normalizeOrderItem) : [],
    goodsAmount: data?.goodsAmount ?? '0.00',
    freightAmount: data?.freightAmount ?? '0.00',
    payAmount: data?.payAmount ?? '0.00',
    totalQty: Number(data?.totalQty ?? 0),
    payAvailable: Boolean(data?.payAvailable),
    mockPayEnabled: Boolean(data?.mockPayEnabled),
  }
}

/**
 * 提交订单（POST /app/mall/orders；支持 expectedPayAmount 防跳价与 clientOrderToken 防重）。
 */
export async function createMallOrder(payload: MallOrderCreateRequest): Promise<MallOrderVO> {
  const data = await request<MallOrderVO>({
    url: '/app/mall/orders',
    method: 'POST',
    data: payload,
  })
  return normalizeOrder(data)
}

/**
 * 查询本人订单详情（GET /app/mall/orders/{orderNo}）。
 */
export async function getMallOrderDetail(orderNo: string): Promise<MallOrderVO> {
  const data = await request<MallOrderVO>({
    url: `/app/mall/orders/${encodeURIComponent(orderNo.trim())}`,
    method: 'GET',
  })
  return normalizeOrder(data)
}

/**
 * 发起或重拉订单支付（POST /app/mall/orders/{orderNo}/pay）。
 */
export function initiateMallOrderPay(
  orderNo: string,
  payload: MallOrderPayRequest,
): Promise<PayUnifiedOrderResult> {
  return request<PayUnifiedOrderResult>({
    url: `/app/mall/orders/${encodeURIComponent(orderNo.trim())}/pay`,
    method: 'POST',
    data: payload,
  })
}

/**
 * 非生产环境受控模拟确认支付（POST /app/mall/orders/{orderNo}/mock-pay）。
 */
export function confirmMallOrderMockPay(
  orderNo: string,
  payload: MallOrderMockPayRequest = {},
): Promise<MallMockPayResultVO> {
  return request<MallMockPayResultVO>({
    url: `/app/mall/orders/${encodeURIComponent(orderNo.trim())}/mock-pay`,
    method: 'POST',
    data: payload,
  })
}
