import DigitalBusiness from "./DigitalBusiness";
import Accounting from "./Accounting";
import Marketing from "./Marketing";
import HealthcareManagement from "./HealthcareManagement";
import Hotel from "./Hotel";
import Tourism from "./Tourism";
import Logistics from "./Logistics";
import FoodNutrition from "./FoodNutrition";
import Automotive from "./Automotive";
import Electrical from "./Electrical";
import Electronics from "./Electronics";
import Architecture from "./Architecture";
import RetailManagement from "./RetailManagement";

/* slug ของสาขา -> คอมโพเนนต์หน้าห้องเรียน */
const departmentPages = {
  "digital-business": DigitalBusiness,
  "accounting": Accounting,
  "marketing": Marketing,
  "healthcare-management": HealthcareManagement,
  "hotel": Hotel,
  "tourism": Tourism,
  "logistics": Logistics,
  "food-nutrition": FoodNutrition,
  "automotive": Automotive,
  "electrical": Electrical,
  "electronics": Electronics,
  "architecture": Architecture,
  "retail-management": RetailManagement,
};

export default departmentPages;