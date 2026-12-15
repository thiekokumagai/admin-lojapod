import { useState, useEffect, useMemo } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Trash2, Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ProductSearch } from "@/components/orders/ProductSearch";
import { saleStockLimit } from "@/utils/stock-tracking";
import { CustomerSearch } from "@/components/orders/CustomerSearch";
import { OrderSummary } from "@/components/orders/OrderSummary";
import { referralAppliedOnEdit } from "@/utils/referral-edit";
import type { ProductResponse } from "@/types/product";
import { customersService, type Customer, type CustomerAddress } from "@/services/customers.service";
import { getProductById } from "@/services/product.service";
import type { Coupon } from "@/services/coupon.service";
import { useOrderDetails, useUpdateOrderFull } from "@/hooks/useOrders";
import { useToast } from "@/components/ui/use-toast";
import { isPromoAllowed } from "@/utils/promoPayment";
import { buildImageUrl } from "@/utils/image-url";
import { useSettings } from "@/hooks/useSettings";
import { useFreight } from "@/hooks/useFreight";
import { formatFreightDestinationAddress } from "@/utils/freight-address";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { SimpleAddressForm } from "@/components/orders/SimpleAddressForm";
import type { Combo } from "@/services/combo.service";
import { WeighingDialog, type WeighingResult } from "@/components/orders/WeighingDialog";
import { formatWeighedLine, weighedPrice, type WeightSource } from "@/lib/weight";

interface OrderItem {
  productId?: string;
  productItemId?: string;
  comboId?: string;
  isCombo?: boolean;
  title: string;
  price: number;
  quantity: number;
  imageUrl?: string;
  variation?: string;
  maxStock?: number;
  isPromo?: boolean;
  oldPrice?: number;
  /** Venda por peso: cada pesagem é uma linha (quantidade 1) com id próprio. */
  weighingId?: string;
  weightKg?: number;
  weightSource?: WeightSource;
  pricePerKg?: number;
  promoPricePerKg?: number;
  unitPricePerKg?: number;
}

const newWeighingId = () => `w-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

export default function EditOrderPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();
  
  const { data: order, isLoading } = useOrderDetails(id ?? "");
  const updateMutation = useUpdateOrderFull();

  const [orderItems, setOrderItems] = useState<OrderItem[]>([]);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [selectedAddress, setSelectedAddress] = useState<CustomerAddress | null>(null);
  const [deliveryModality, setDeliveryModality] = useState<"DELIVERY" | "STORE_PICKUP">("DELIVERY");
  
  const [coupon, setCoupon] = useState<Coupon | null>(null);
  const [paymentMethod, setPaymentMethod] = useState("");
  const [isPaid, setIsPaid] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isBudgetMode, setIsBudgetMode] = useState(false);
  const [customTotal, setCustomTotal] = useState("");
  const [showProductPrices, setShowProductPrices] = useState(true);
  const [needsChange, setNeedsChange] = useState(false);
  const [changeFor, setChangeFor] = useState("");
  const [orderNote, setOrderNote] = useState("");
  
  const [productForVariation, setProductForVariation] = useState<ProductResponse | null>(null);
  const [productToWeigh, setProductToWeigh] = useState<ProductResponse | null>(null);

  const { data: storeSettings } = useSettings();
  const { calculate, loading: isCalculatingFreight } = useFreight();

  const [deliveryFee, setDeliveryFee] = useState(0);
  const [creditInstallments, setCreditInstallments] = useState(1);

  // Load existing order data
  useEffect(() => {
    if (order) {
      // Configura itens iniciais, depois busca infos atualizadas de promo/preço antigo
      const initialItems = order.items.map((item: any) => ({
        productId: item.productId,
        productItemId: item.productItemId,
        comboId: item.comboId || (item.combo ? item.combo.id : undefined),
        isCombo: !!(item.comboId || item.isCombo || item.combo),
        title: item.productName || (item.combo ? item.combo.name : "Item"),
        price: item.price,
        quantity: item.quantity,
        imageUrl: item.imageUrl || (item.combo ? item.combo.imageUrl : undefined),
        variation: item.variation || undefined,
        maxStock: undefined, 
        isPromo: false, // will be updated below
        oldPrice: item.price,
        // Pesagem já gravada: mantém o peso; o preço/kg é atualizado com o cadastro logo abaixo
        ...(item.weightKg
          ? {
              weighingId: newWeighingId(),
              weightKg: Number(item.weightKg),
              weightSource: item.weightSource ?? "MANUAL",
              pricePerKg: Number(item.unitPricePerKg) || item.price,
              unitPricePerKg: Number(item.unitPricePerKg) || item.price,
            }
          : {}),
      }));
      setOrderItems(initialItems);

      const loadProductsData = async () => {
        try {
          const enrichedItems = await Promise.all(
            initialItems.map(async (item) => {
              if (item.isCombo || !item.productId) {
                return item;
              }
              try {
                const product = await getProductById(item.productId);
                if (product && item.weightKg) {
                  return { ...item, pricePerKg: product.price ?? item.pricePerKg, promoPricePerKg: product.promotionalPrice };
                }
                if (product) {
                  return {
                    ...item,
                    price: product.promotionalPrice || product.price || item.price,
                    isPromo: !!product.promotionalPrice,
                    oldPrice: product.price || item.price,
                  };
                }
              } catch (e) {
                console.warn("Could not fetch product", item.productId);
              }
              return item;
            })
          );
          setOrderItems(enrichedItems);
        } catch (e) {
          console.error("Error enriching items", e);
        }
      };
      loadProductsData();

      const orderAddressObj: CustomerAddress = {
        id: "endereco-pedido",
        customerId: order.customerId || "",
        street: order.street,
        number: order.number,
        neighborhood: order.neighborhood,
        city: order.city,
        state: order.state,
        cep: order.cep,
        complement: order.complement || "",
        isDefault: true,
      };

      // Carrega os endereços salvos do cliente do banco de dados
      const loadFullCustomerData = async () => {
        let fullCustomer: Customer | null = null;
        if (order.customerId) {
          fullCustomer = await customersService.getCustomerById(order.customerId).catch(() => null);
        }
        if (!fullCustomer && order.customerPhone) {
          const searchRes = await customersService.getCustomers({ search: order.customerPhone }).catch(() => null);
          if (searchRes && searchRes.data && searchRes.data.length > 0) {
            fullCustomer = searchRes.data[0];
          }
        }

        if (fullCustomer && fullCustomer.addresses && fullCustomer.addresses.length > 0) {
          const matchedAddr = fullCustomer.addresses.find(
            a => a.street === order.street && a.number === order.number
          );
          let allAddresses = [...fullCustomer.addresses];

          if (matchedAddr) {
            allAddresses = allAddresses.map(a => ({
              ...a,
              isDefault: a.id === matchedAddr.id
            }));
            setSelectedAddress(matchedAddr);
          } else {
            allAddresses = [orderAddressObj, ...allAddresses.map(a => ({ ...a, isDefault: false }))];
            setSelectedAddress(orderAddressObj);
          }

          setSelectedCustomer({
            ...fullCustomer,
            name: order.customerName || fullCustomer.name,
            phone: order.customerPhone || fullCustomer.phone,
            addresses: allAddresses
          });
        } else {
          setSelectedCustomer({
            id: order.customerId || "",
            name: order.customerName,
            phone: order.customerPhone,
            addresses: [orderAddressObj]
          });
          setSelectedAddress(orderAddressObj);
        }
      };

      loadFullCustomerData();
      if (order.coupon) {
        setCoupon({
          id: order.couponId || "",
          code: "",
          title: order.coupon.title,
          type: order.coupon.type as any,
          value: 0,
          currentUses: 0,
          isActive: true
        });
      }
      setPaymentMethod(order.paymentMethod === 'pix' ? 'PIX' : order.paymentMethod === 'credit' ? 'Cartão de Crédito' : order.paymentMethod === 'debit' ? 'Cartão de Débito' : order.paymentMethod === 'cash' ? 'Dinheiro' : (order.paymentMethod === 'meal_voucher' || order.paymentMethod === 'vale_refeicao') ? 'Vale refeição' : (order.paymentMethod === 'food_voucher' || order.paymentMethod === 'vale_alimentacao') ? 'Vale alimentação' : order.paymentMethod);
      setIsPaid(order.paymentStatus === "PAID");
      setCreditInstallments(order.installments || 1);
      setCustomTotal("");
      setOrderNote(order.observation || "");
      if (order.amountProvided && order.amountProvided > order.totalOrder) {
        setNeedsChange(true);
        setChangeFor(new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(order.amountProvided));
      } else {
        setNeedsChange(false);
        setChangeFor("");
      }
      setDeliveryModality(order.deliveryModality === "STORE_PICKUP" ? "STORE_PICKUP" : "DELIVERY");
    }
  }, [order]);
  const promoAllowedNow = isPromoAllowed(paymentMethod, storeSettings?.promoPaymentMethods);
  const effectiveItems = orderItems.map(item => {
    // Por peso: o preço/kg (regular ou promocional) acompanha a forma de pagamento, como nos outros itens
    if (item.weightKg) {
      const priced = weighedPrice({
        weightKg: item.weightKg,
        pricePerKg: item.pricePerKg ?? item.price,
        promoPricePerKg: item.promoPricePerKg,
        promoAllowed: promoAllowedNow,
      });
      return { ...item, price: priced.price, unitPricePerKg: priced.unitPricePerKg, isPromo: false };
    }
    if (!promoAllowedNow && item.isPromo && item.oldPrice) {
      return { ...item, price: item.oldPrice };
    }
    return item;
  });

  const subtotal = effectiveItems.reduce((acc, item) => acc + item.price * item.quantity, 0);
  const nonPromoItemsTotal = effectiveItems.reduce((acc, item) => acc + (!item.isPromo ? item.price * item.quantity : 0), 0);

  useEffect(() => {
    if (deliveryModality === "STORE_PICKUP") {
      setDeliveryFee(0);
      return;
    }

    const type = storeSettings?.deliveryType || "DISTANCE";
    if (type === "NO_FEE") {
      setDeliveryFee(0);
      return;
    }
    if (type === "FIXED_FEE") {
      setDeliveryFee(storeSettings?.deliveryFixedFee ? Number(storeSettings.deliveryFixedFee) : 0);
      return;
    }
    if (type === "TO_COMBINE") {
      setDeliveryFee(-1);
      return;
    }

    // DISTANCE (padrão)
    if (selectedAddress) {
      const fullDest = formatFreightDestinationAddress(selectedAddress);
      calculate(fullDest, subtotal).then(res => {
        if (res && !res.error && res.freightPrice !== null) {
          setDeliveryFee(res.freightPrice);
        } else if (res && res.freightPrice === null && !res.error) {
          setDeliveryFee(-1);
        } else {
          setDeliveryFee(0);
        }
      });
    } else {
      setDeliveryFee(0);
    }
  }, [deliveryModality, selectedAddress, calculate, storeSettings?.deliveryType, storeSettings?.deliveryFixedFee, subtotal]);

  const pixDiscountPercent = useMemo(() => {
    const rule = storeSettings?.paymentRules?.find((r: any) => r.paymentMethod === 'pix' && r.type === 'discount');
    return rule ? rule.value : 0;
  }, [storeSettings]);

  const debitFeePercent = useMemo(() => {
    const rule = storeSettings?.paymentRules?.find((r: any) => r.paymentMethod === 'debit' && r.type === 'charge');
    return (rule && rule.passedToCustomer !== false) ? rule.value : 0;
  }, [storeSettings]);

  const installmentsOptions = useMemo(() => {
    const rules = storeSettings?.paymentRules?.filter((r: any) => r.paymentMethod === 'credit' && r.type === 'charge') || [];
    const options: { value: number; interest: number }[] = [];
    
    if (rules.length > 0) {
      rules.sort((a: any, b: any) => (a.parcelaMin || 0) - (b.parcelaMin || 0));
      rules.forEach((rule: any) => {
         const min = rule.parcelaMin !== undefined && rule.parcelaMin !== null && rule.parcelaMin > 0 ? rule.parcelaMin : 1;
         const max = rule.parcelaMax !== undefined && rule.parcelaMax !== null && rule.parcelaMax > 0 ? rule.parcelaMax : min;
         const interest = rule.passedToCustomer !== false ? rule.value : 0; 
         for (let i = min; i <= max; i++) {
             if (!options.find(o => o.value === i)) {
                 options.push({ value: i, interest: interest });
             }
         }
      });
    }

    if (!options.find(o => o.value === 1)) {
      options.push({ value: 1, interest: 0 });
    }

    return options.sort((a, b) => a.value - b.value);
  }, [storeSettings]);

  const couponBaseTotal = (coupon && coupon.applyToPromotionalItems === false) ? nonPromoItemsTotal : subtotal;

  const discount = coupon ? (
    coupon.type === "VALUE"
      ? Math.min(coupon.value || 0, couponBaseTotal)
      : coupon.type === "PERCENTAGE"
        ? couponBaseTotal * ((coupon.value || 0) / 100)
        : 0
  ) : 0;
  
  const totalAfterCoupon = Math.max(0, subtotal - discount);
  const isFreeShippingBySettings = useMemo(() => {
    if (!storeSettings?.freeShippingEnabled) return false;
    const minVal = Number(storeSettings.freeShippingMinValue);
    if (isNaN(minVal) || minVal <= 0) return false;
    return subtotal > 0 && subtotal >= minVal;
  }, [storeSettings?.freeShippingEnabled, storeSettings?.freeShippingMinValue, subtotal]);

  const isFreeShippingByCoupon = useMemo(() => {
    return coupon?.type === 'FREE_SHIPPING' && (coupon.applyToPromotionalItems !== false || nonPromoItemsTotal > 0);
  }, [coupon, nonPromoItemsTotal]);

  const isFreeShippingApplicable = isFreeShippingByCoupon || isFreeShippingBySettings;

  const effectiveDeliveryFee = deliveryModality === "STORE_PICKUP" || isFreeShippingApplicable
    ? 0
    : (deliveryFee === -1 ? 0 : deliveryFee);
  const pixDiscountBase = Math.min(nonPromoItemsTotal, totalAfterCoupon);
  
  const pixDiscountAmount = paymentMethod === "PIX" ? pixDiscountBase * (pixDiscountPercent / 100) : 0;
  const discountedProductsTotal = totalAfterCoupon - pixDiscountAmount;
  const referralApplied = referralAppliedOnEdit(order, discountedProductsTotal);

  const effectiveCreditInstallments = paymentMethod === "Cartão de Crédito" ? creditInstallments : 1;
  const selectedInstallment = installmentsOptions.find((opt) => opt.value === effectiveCreditInstallments) ?? installmentsOptions[0];
  const creditInterestAmount = paymentMethod === "Cartão de Crédito" 
    ? (totalAfterCoupon + effectiveDeliveryFee) * (selectedInstallment.interest / 100)
    : paymentMethod === "Cartão de Débito"
      ? (totalAfterCoupon + effectiveDeliveryFee) * (debitFeePercent / 100)
      : 0;

  const total = discountedProductsTotal - referralApplied + effectiveDeliveryFee + creditInterestAmount;
  const parsedCustomTotal = parseFloat(customTotal.replace(/\./g, '').replace(',', '.'));
  const finalTotal = !isNaN(parsedCustomTotal) && customTotal.trim() !== "" ? parsedCustomTotal : total;

  const isAddressRequired = deliveryModality === "DELIVERY" && !isBudgetMode;
  const isCustomerBlocked = Boolean(selectedCustomer?.isBlocked);

  const isValid = !isCustomerBlocked && (isBudgetMode || (selectedCustomer !== null && (!isAddressRequired || selectedAddress !== null))) && orderItems.length > 0 && paymentMethod !== "" && (paymentMethod !== "Dinheiro" || !needsChange || (changeFor.trim() !== "" && parseFloat(changeFor.replace(/\./g, '').replace(',', '.')) >= finalTotal));

  const handleSubmit = async () => {
    if (!id || !isValid || (!isBudgetMode && !selectedCustomer)) return;
    
    if (isBudgetMode) {
      toast({
        title: "Modo Orçamento",
        description: "Orçamentos servem apenas para calcular preços e não são salvos.",
      });
      return;
    }

    setIsSubmitting(true);
    try {
      let finalCustomerId = selectedCustomer.id;
      let finalCustomerName = selectedCustomer.name;
      let finalCustomerPhone = selectedCustomer.phone;

      // Se o cliente existe no banco, atualiza nome e telefone no cadastro dele
      if (selectedCustomer.id && !selectedCustomer.id.startsWith("temp_")) {
        try {
          await customersService.updateCustomer(selectedCustomer.id, {
            name: selectedCustomer.name,
            phone: selectedCustomer.phone,
          });
        } catch (err) {
          console.warn("Não foi possível atualizar o cliente no banco ao editar pedido:", err);
        }
      } else if (!selectedCustomer.id || selectedCustomer.id.startsWith("temp_")) {
        // Se era um cliente temporário, cria no banco de dados
        try {
          const createdCust = await customersService.createCustomer({
            name: selectedCustomer.name,
            phone: selectedCustomer.phone,
          });
          if (createdCust && createdCust.id) {
            finalCustomerId = createdCust.id;
          }
        } catch (err) {
          console.warn("Não foi possível cadastrar o cliente no banco ao editar pedido:", err);
        }
      }

      // Se houver um endereço selecionado e o cliente tiver ID no banco, atualiza ou adiciona o endereço no cliente
      if (deliveryModality !== "STORE_PICKUP" && finalCustomerId && !finalCustomerId.startsWith("temp_") && selectedAddress) {
        const isTempAddress = !selectedAddress.id || selectedAddress.id.startsWith("temp_") || selectedAddress.id === "endereco-pedido" || selectedAddress.id.startsWith("addr_");
        const payloadAddr = {
          street: selectedAddress.street,
          number: selectedAddress.number,
          neighborhood: selectedAddress.neighborhood,
          city: selectedAddress.city,
          state: selectedAddress.state,
          cep: selectedAddress.cep,
          complement: selectedAddress.complement,
        };

        if (isTempAddress) {
          try {
            await customersService.addAddress(finalCustomerId, payloadAddr);
          } catch (err) {
            console.warn("Não foi possível adicionar o endereço no cliente ao editar pedido:", err);
          }
        } else {
          try {
            await customersService.updateAddress(finalCustomerId, selectedAddress.id, payloadAddr);
          } catch (err) {
            console.warn("Não foi possível atualizar o endereço no cliente ao editar pedido:", err);
          }
        }
      }

      const payload = {
        customerName: finalCustomerName,
        customerPhone: finalCustomerPhone,
        customerId: finalCustomerId && !finalCustomerId.startsWith("temp_") ? finalCustomerId : undefined,
        deliveryModality: deliveryModality,
        itemsTotal: Number(subtotal.toFixed(2)),
        freight: deliveryModality === "STORE_PICKUP" || isFreeShippingApplicable ? 0 : (deliveryFee === -1 ? -1 : Number(deliveryFee.toFixed(2))),
        paymentDiscount: paymentMethod === 'PIX' ? Number(pixDiscountAmount.toFixed(2)) : 0,
        installmentSurcharge: (paymentMethod === 'Cartão de Crédito' || paymentMethod === 'Cartão de Débito') ? Number(creditInterestAmount.toFixed(2)) : 0,
        couponTitle: coupon?.title || undefined,
        couponDiscount: coupon?.type !== 'FREE_SHIPPING' ? Number(discount.toFixed(2)) : 0,
        couponFreightDiscount: isFreeShippingByCoupon ? (deliveryFee === -1 ? 0 : Number(deliveryFee.toFixed(2))) : 0,
        totalOrder: Number(finalTotal.toFixed(2)),
        totalReceived: isPaid ? Number(finalTotal.toFixed(2)) : 0,
        paymentType: paymentMethod === 'PIX' ? 'online' : 'entrega',
        paymentMethod: paymentMethod === 'PIX' ? 'pix' : paymentMethod === 'Cartão de Crédito' ? 'credit' : paymentMethod === 'Cartão de Débito' ? 'debit' : paymentMethod === 'Dinheiro' ? 'cash' : (paymentMethod === 'Vale refeição' || paymentMethod === 'Vale Refeição') ? 'meal_voucher' : (paymentMethod === 'Vale alimentação' || paymentMethod === 'Vale Alimentação') ? 'food_voucher' : paymentMethod,
        paymentStatus: isPaid ? "PAID" : "PENDING",
        installments: paymentMethod === 'Cartão de Crédito' ? effectiveCreditInstallments : 1,
        showProductPrices: showProductPrices,
        amountProvided: paymentMethod === 'Dinheiro' && needsChange ? Number(parseFloat(changeFor.replace(/\./g, '').replace(',', '.')).toFixed(2)) : (paymentMethod === 'Dinheiro' ? Number(finalTotal.toFixed(2)) : undefined),
        changeAmount: paymentMethod === 'Dinheiro' && needsChange ? Number(Math.max(0, parseFloat(changeFor.replace(/\./g, '').replace(',', '.')) - finalTotal).toFixed(2)) : undefined,
        street: deliveryModality === "STORE_PICKUP" ? (storeSettings?.street || "Retirada na loja") : (selectedAddress?.street || "Local"),
        number: deliveryModality === "STORE_PICKUP" ? (storeSettings?.number || "S/N") : (selectedAddress?.number || "S/N"),
        neighborhood: deliveryModality === "STORE_PICKUP" ? (storeSettings?.neighborhood || "Centro") : (selectedAddress?.neighborhood || "Local"),
        city: deliveryModality === "STORE_PICKUP" ? (storeSettings?.city || storeSettings?.searchCity || "Campo Grande") : (selectedAddress?.city || storeSettings?.searchCity || "Campo Grande"),
        state: deliveryModality === "STORE_PICKUP" ? (storeSettings?.state || "MS") : (selectedAddress?.state || "MS"),
        cep: deliveryModality === "STORE_PICKUP" ? (storeSettings?.cep || "00000-000") : (selectedAddress?.cep || "00000-000"),
        complement: deliveryModality === "STORE_PICKUP" ? (storeSettings?.complement || "") : (selectedAddress?.complement || ""),
        observation: orderNote.trim(),
        items: effectiveItems.map(item => ({
          productId: item.isCombo ? undefined : item.productId,
          comboId: item.isCombo ? (item.comboId || item.productId) : undefined,
          isCombo: !!item.isCombo,
          productItemId: item.productItemId,
          productName: item.title,
          quantity: item.quantity,
          price: item.price,
          variation: item.variation || "",
          ...(item.weightKg
            ? { weightKg: item.weightKg, unitPricePerKg: item.unitPricePerKg, weightSource: item.weightSource }
            : {}),
        }))
      };

      await updateMutation.mutateAsync({ id, payload });
      toast({
        title: "Pedido editado com sucesso!",
        description: "As alterações foram salvas e enviadas para impressão."
      });
      navigate("/pedidos");
    } catch (error: any) {
      const errorMessage = error?.response?.data?.message || "Tente novamente ou verifique os dados.";
      toast({
        title: "Erro ao editar pedido",
        description: Array.isArray(errorMessage) ? errorMessage[0] : errorMessage,
        variant: "destructive"
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAddCombo = (combo: Combo) => {
    setOrderItems((prev) => {
      const existing = prev.find((item) => item.isCombo && (item.comboId === combo.id || item.productId === combo.id));
      if (existing) {
        const newQuantity = existing.quantity + 1;
        if (combo.stock !== undefined && newQuantity > combo.stock) return prev;
        return prev.map((item) => 
          item.isCombo && (item.comboId === combo.id || item.productId === combo.id)
            ? { ...item, quantity: newQuantity }
            : item
        );
      }
      return [
        ...prev,
        {
          productId: combo.id,
          comboId: combo.id,
          isCombo: true,
          title: combo.name,
          price: Number(combo.price),
          quantity: 1,
          imageUrl: combo.imageUrl || undefined,
          maxStock: combo.stock,
          isPromo: (combo.originalPrice || 0) > Number(combo.price),
          oldPrice: combo.originalPrice || 0,
        }
      ];
    });
  };

  const handleAddWeighing = (product: ProductResponse, result: WeighingResult) => {
    setOrderItems((prev) => [
      ...prev,
      {
        productId: product.id,
        productItemId: product.items?.[0]?.id,
        title: product.title,
        price: result.price,
        quantity: 1,
        imageUrl: product.images?.[0]?.url,
        weighingId: newWeighingId(),
        weightKg: result.weightKg,
        weightSource: result.weightSource,
        pricePerKg: product.price ?? 0,
        promoPricePerKg: product.promotionalPrice,
        unitPricePerKg: result.unitPricePerKg,
      },
    ]);
  };

  const handleRemoveWeighing = (weighingId: string) => {
    setOrderItems((prev) => prev.filter((item) => item.weighingId !== weighingId));
  };

  const handleAddProduct = (product: ProductResponse) => {
    if (product.isSoldByWeight) {
      setProductToWeigh(product);
      return;
    }
    if (product.variations && product.variations.length > 0 && product.items && product.items.length > 0) {
      setProductForVariation(product);
      return;
    }
    const defaultItem = product.items?.[0];
    // Sem controle de estoque: sem limite de quantidade
    const stockLimit = saleStockLimit(product, product.totalStock);
    setOrderItems((prev) => {
      const existing = prev.find((item) => !item.isCombo && item.productId === product.id && !item.variation);
      if (existing) {
        const newQuantity = existing.quantity + 1;
        if (stockLimit !== undefined && newQuantity > stockLimit) return prev;
        return prev.map((item) => 
          !item.isCombo && item.productId === product.id && !item.variation ? { ...item, quantity: newQuantity } : item
        );
      }
      return [
        ...prev,
        {
          productId: product.id,
          productItemId: defaultItem?.id,
          title: product.title,
          price: product.promotionalPrice || product.price || 0,
          quantity: 1,
          imageUrl: product.images?.[0]?.url,
          maxStock: stockLimit,
          isPromo: !!product.promotionalPrice,
          oldPrice: product.price || 0,
        }
      ];
    });
  };

  const confirmAddVariation = (selectedItem: any) => {
    if (!productForVariation || !selectedItem) return;
    const variationLabel = selectedItem.options.map((o: any) => o.optionValue).join(" - ");
    const stockLimit = saleStockLimit(productForVariation, selectedItem.stock);
    setOrderItems((prev) => {
      const existing = prev.find((item) => !item.isCombo && item.productId === productForVariation.id && item.variation === variationLabel);
      if (existing) {
        const newQuantity = existing.quantity + 1;
        if (stockLimit !== undefined && newQuantity > stockLimit) return prev;
        return prev.map((item) => 
          !item.isCombo && item.productId === productForVariation.id && item.variation === variationLabel ? { ...item, quantity: newQuantity } : item
        );
      }
      return [
        ...prev,
        {
          productId: productForVariation.id,
          productItemId: selectedItem.id,
          title: productForVariation.title,
          price: productForVariation.promotionalPrice || productForVariation.price || 0,
          quantity: 1,
          imageUrl: productForVariation.images?.[0]?.url,
          variation: variationLabel,
          maxStock: stockLimit,
          isPromo: !!productForVariation.promotionalPrice,
          oldPrice: productForVariation.price || 0,
        }
      ];
    });
    setProductForVariation(null);
  };

  const handleUpdateQuantity = (productId: string | undefined, variation: string | undefined, quantity: number, isCombo?: boolean) => {
    if (quantity < 1) return;
    setOrderItems((prev) => 
      prev.map((item) => {
        const matches = isCombo
          ? item.isCombo && (item.comboId === productId || item.productId === productId)
          : !item.isCombo && item.productId === productId && item.variation === variation;

        if (matches) {
          if (item.maxStock !== undefined && quantity > item.maxStock) {
            return item;
          }
          return { ...item, quantity };
        }
        return item;
      })
    );
  };

  const handleRemoveProduct = (productId: string | undefined, variation: string | undefined, isCombo?: boolean) => {
    setOrderItems((prev) => prev.filter((item) => {
      if (isCombo) {
        return !(item.isCombo && (item.comboId === productId || item.productId === productId));
      }
      return !(!item.isCombo && item.productId === productId && item.variation === variation);
    }));
  };

  if (isLoading) {
    return (
      <div className="flex h-[50vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-violet-600" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Topbar */}
      <div className="flex items-center gap-4">
        <Button 
          variant="ghost" 
          size="icon" 
          onClick={() => navigate(-1)}
          className="rounded-full hover:bg-slate-100"
        >
          <ArrowLeft className="h-5 w-5 text-slate-600" />
        </Button>
        <div>
          <h1 className="text-3xl font-extrabold text-slate-800 tracking-tight">Editar Pedido #{order?.orderNumber}</h1>
          <p className="text-sm text-slate-500 font-medium">Altere produtos, cliente ou desconto.</p>
        </div>
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Left Column - Products and Customer */}
        <div className="lg:col-span-2 space-y-6">
          {/* Product Search Section */}
          <div className="bg-white rounded-2xl border border-slate-200/60 p-4 sm:p-6 shadow-sm">
            <h2 className="text-lg font-bold text-slate-800 mb-4">Produtos</h2>
            <ProductSearch onSelectProduct={handleAddProduct} onSelectCombo={handleAddCombo} />
            
            {orderItems.length > 0 && (
              <div className="mt-6 space-y-3">
                {effectiveItems.map((item, index) => (
                  <div key={item.weighingId ?? `${item.productId || item.comboId}-${index}`} className="flex flex-col sm:flex-row sm:items-center justify-between p-3 gap-3 border border-slate-100 rounded-xl bg-slate-50">
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      {item.imageUrl ? (
                        <img src={buildImageUrl(item.imageUrl)} alt={item.title} className="w-10 h-10 shrink-0 rounded-md object-cover" />
                      ) : (
                        <div className="w-10 h-10 shrink-0 rounded-md bg-slate-100 flex items-center justify-center">
                          <span className="text-xs text-slate-400">Sem img</span>
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-semibold text-slate-700 text-sm leading-snug break-words">{item.title}</span>
                          {item.isCombo && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-700">
                              Combo
                            </span>
                          )}
                        </div>
                        {item.variation && <div className="text-xs text-slate-500 mt-0.5">{item.variation}</div>}
                        {item.weightKg && item.unitPricePerKg && (
                          <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                            {formatWeighedLine(item.weightKg, item.unitPricePerKg)}
                            {item.weightSource === "MANUAL" && " · digitado"}
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center justify-between sm:justify-end gap-3 sm:gap-4 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-200/60">
                      <div className="text-left sm:text-right flex flex-col sm:items-end">
                        {item.isPromo && item.oldPrice && !isPromoAllowed(paymentMethod, storeSettings?.promoPaymentMethods) && (
                          <span className="text-[10px] text-amber-500 font-bold">Sem preço promocional</span>
                        )}
                        {item.isPromo && item.oldPrice && isPromoAllowed(paymentMethod, storeSettings?.promoPaymentMethods) && (
                          <span className="text-[11px] text-muted-foreground line-through">
                            {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(item.oldPrice * item.quantity)}
                          </span>
                        )}
                        <span className="font-bold text-slate-700 text-sm">
                          {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(item.price * item.quantity)}
                        </span>
                      </div>
                      {item.weighingId ? (
                        <Button 
                          variant="ghost"
                          size="icon" 
                          aria-label="Remover pesagem"
                          className="h-8 w-8 text-rose-500 hover:text-rose-600 hover:bg-rose-50 rounded-md shrink-0 ml-1 sm:ml-2"
                          onClick={() => handleRemoveWeighing(item.weighingId!)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      ) : (
                      <div className="flex items-center gap-1.5 sm:gap-2">
                        <Button 
                          variant="outline" 
                          size="icon" 
                          className="h-7 w-7 rounded-md"
                          onClick={() => handleUpdateQuantity(item.comboId || item.productId, item.variation, item.quantity - 1, item.isCombo)}
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </Button>
                        <span className="w-6 text-center font-medium text-sm">{item.quantity}</span>
                        <Button 
                          variant="outline" 
                          size="icon" 
                          className="h-7 w-7 rounded-md disabled:opacity-50"
                          disabled={item.maxStock !== undefined && item.quantity >= item.maxStock}
                          onClick={() => handleUpdateQuantity(item.comboId || item.productId, item.variation, item.quantity + 1, item.isCombo)}
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </Button>
                        <Button 
                          variant="ghost" 
                          size="icon" 
                          className="h-8 w-8 text-rose-500 hover:text-rose-600 hover:bg-rose-50 rounded-md shrink-0 ml-1 sm:ml-2"
                          onClick={() => handleRemoveProduct(item.comboId || item.productId, item.variation, item.isCombo)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Customer Search Section */}
          <div className="bg-white rounded-2xl border border-slate-200/60 p-6 shadow-sm">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-bold text-slate-800">Cliente</h2>
              <div className="flex items-center gap-2">
                <Switch 
                  checked={isBudgetMode} 
                  onCheckedChange={(val) => {
                    setIsBudgetMode(val);
                    if (val) {
                      setSelectedCustomer(null);
                      setSelectedAddress(null);
                    }
                  }} 
                />
                <Label className="text-sm font-medium text-slate-600 cursor-pointer" onClick={() => setIsBudgetMode(!isBudgetMode)}>Modo Orçamento</Label>
              </div>
            </div>
            {/* Modalidade de Entrega */}
            <div className="flex w-full gap-2 p-1 bg-slate-100 rounded-xl mb-4">
              <button
                type="button"
                className={`flex-1 py-2 px-3 rounded-lg text-sm font-semibold transition-all flex items-center justify-center gap-2 ${
                  deliveryModality === "DELIVERY"
                    ? "bg-white text-slate-800 shadow-sm"
                    : "text-slate-500 hover:text-slate-700"
                }`}
                onClick={() => setDeliveryModality("DELIVERY")}
              >
                🚚 Entrega
               </button>
              <button
                type="button"
                className={`flex-1 py-2 px-3 rounded-lg text-sm font-semibold transition-all flex items-center justify-center gap-2 ${
                  deliveryModality === "STORE_PICKUP"
                    ? "bg-white text-slate-800 shadow-sm"
                    : "text-slate-500 hover:text-slate-700"
                }`}
                onClick={() => setDeliveryModality("STORE_PICKUP")}
              >
                🏪 Retirada na Loja
              </button>
            </div>

            {deliveryModality === "STORE_PICKUP" && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800 font-medium flex items-center gap-2 mb-4">
                <span className="text-base">🏪</span>
                <span>Pedido para <strong>Retirada na Loja</strong> (sem taxa de frete).</span>
              </div>
            )}
            
            {isBudgetMode ? (
              <div className="space-y-4">
                <div className="p-4 bg-orange-50 border border-orange-200 rounded-xl text-sm text-orange-700">
                  <strong>Atenção:</strong> No modo orçamento o pedido não é salvo no sistema. Apenas calcule o frete buscando um endereço.
                </div>
                
                {selectedAddress ? (
                  <div className="p-4 border border-slate-200 rounded-xl bg-slate-50 relative">
                    <div className="font-medium text-slate-800">Endereço de Entrega (Orçamento)</div>
                    <div className="text-sm text-slate-500 mt-1">
                      {selectedAddress.street}, {selectedAddress.number} - {selectedAddress.neighborhood}
                    </div>
                    <Button 
                      variant="ghost" 
                      size="sm" 
                      className="absolute top-2 right-2 text-slate-500"
                      onClick={() => setSelectedAddress(null)}
                    >
                      Alterar
                    </Button>
                  </div>
                ) : (
                  <SimpleAddressForm 
                    onCancel={() => {}}
                    onSave={(addr) => setSelectedAddress(addr)}
                  />
                )}
              </div>
            ) : (
              <CustomerSearch 
                initialCustomer={selectedCustomer}
                onSelectCustomer={setSelectedCustomer} 
                onSelectAddress={setSelectedAddress} 
                mode="edit"
                hideAddress={deliveryModality === "STORE_PICKUP"}
              />
            )}

            {!isBudgetMode && selectedCustomer && (
              <div className="mt-6">
                <Label className="text-sm font-medium text-slate-700 mb-2 block">Observação do Pedido (Opcional)</Label>
                <textarea 
                  className="w-full flex min-h-[80px] rounded-md border border-slate-200 bg-transparent px-3 py-2 text-sm shadow-sm placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-slate-950 disabled:cursor-not-allowed disabled:opacity-50"
                  placeholder="Ex: Entregar na portaria, troco para 100..."
                  value={orderNote}
                  onChange={(e) => setOrderNote(e.target.value)}
                />
              </div>
            )}
          </div>
        </div>

        {/* Right Column - Summary and Payment */}
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200/60 p-6 shadow-sm sticky top-6">
            <h2 className="text-lg font-bold text-slate-800 mb-4">Resumo do Pedido</h2>
            <OrderSummary 
              subtotal={subtotal}
              deliveryFee={deliveryFee}
              deliveryModality={deliveryModality}
              isFreeShipping={isFreeShippingApplicable}
              deliveryType={deliveryModality === "STORE_PICKUP" ? undefined : storeSettings?.deliveryType}
              discount={discount}
              total={total}
              coupon={coupon}
              onApplyCoupon={setCoupon}
              paymentMethod={paymentMethod}
              onPaymentMethodChange={setPaymentMethod}
              creditInstallments={creditInstallments}
              onCreditInstallmentsChange={setCreditInstallments}
              installmentsOptions={installmentsOptions}
              isPaid={isPaid}
              onIsPaidChange={setIsPaid}
              onSubmit={handleSubmit}
              isSubmitting={isSubmitting}
              isValid={isValid}
              pixDiscountAmount={pixDiscountAmount}
              referralDiscount={referralApplied}
              creditInterestAmount={creditInterestAmount}
              isCalculatingFreight={isCalculatingFreight}
              isBudgetMode={isBudgetMode}
              customTotal={customTotal}
              onCustomTotalChange={setCustomTotal}
              showProductPrices={showProductPrices}
              onShowProductPricesChange={setShowProductPrices}
              needsChange={needsChange}
              onNeedsChangeChange={setNeedsChange}
              changeFor={changeFor}
              onChangeForChange={setChangeFor}
              submitLabel="Salvar e Imprimir"
              isCustomerBlocked={Boolean(selectedCustomer?.isBlocked)}
            />
          </div>
        </div>
      </div>
      
      {/* Variations Dialog */}
      <Dialog open={!!productForVariation} onOpenChange={(open) => !open && setProductForVariation(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Escolha a Variação</DialogTitle>
            <DialogDescription>
              Selecione a variação desejada para o produto "{productForVariation?.title}".
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 mt-4">
            {productForVariation?.items?.map((item) => {
              const untracked = productForVariation.stockTracked === false;
              const canSell = untracked || item.stock > 0;
              return (
              <div 
                key={item.id} 
                className={`flex items-center justify-between p-3 rounded-lg border ${canSell ? 'hover:bg-slate-50 cursor-pointer border-slate-200' : 'opacity-50 border-slate-100 bg-slate-50 cursor-not-allowed'}`}
                onClick={() => {
                  if (canSell) {
                    confirmAddVariation(item);
                  }
                }}
              >
                <div className="font-medium text-slate-800">
                  {item.options.map(o => o.optionValue).join(" - ")}
                </div>
                <div className="text-sm text-slate-500">
                  {untracked ? "Sem controle de estoque" : `${item.stock} em estoque`}
                </div>
              </div>
              );
            })}
          </div>
        </DialogContent>
      </Dialog>
      <WeighingDialog
        open={!!productToWeigh}
        onOpenChange={(open) => !open && setProductToWeigh(null)}
        product={productToWeigh}
        promoAllowed={promoAllowedNow}
        onConfirm={(result, keepOpen) => {
          if (!productToWeigh) return;
          handleAddWeighing(productToWeigh, result);
          if (!keepOpen) setProductToWeigh(null);
        }}
      />
    </div>
  );
}
